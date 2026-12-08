/**
 * Pure market calculation & deal automation helpers shared by Admin Panel
 * and public market views.
 *
 * DATA RULES:
 * - Only `status === 'approved'` price records are used for public calculations.
 * - Unverified prices are NEVER marked as verified deals.
 */

import {
  calculatePriceStats,
  evaluateMarketStatus,
  generatePriceForecast,
  MIN_FORECAST_POINTS,
} from './priceAnalysis.js'

/**
 * Recompute current prices, historical series, percentage changes, market status,
 * verified counts, and forecast availability for all products from price_reports.
 *
 * @param {Array} products
 * @param {Array} reports
 * @param {number} [minForecastPoints=5]
 */
export function recomputeAllProductMetrics(
  products = [],
  reports = [],
  minForecastPoints = MIN_FORECAST_POINTS
) {
  const approvedByProduct = new Map()
  for (const r of reports) {
    if (r.status !== 'approved') continue
    if (!approvedByProduct.has(r.product_id)) approvedByProduct.set(r.product_id, [])
    approvedByProduct.get(r.product_id).push(r)
  }

  return products.map(product => {
    const prodReports = [...(approvedByProduct.get(product.id) ?? [])].sort(
      (a, b) => new Date(a.reported_at).getTime() - new Date(b.reported_at).getTime()
    )

    const chronologicalObs = prodReports.map(r => ({
      date: String(r.reported_at).slice(0, 10),
      label: new Date(r.reported_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: '2-digit',
      }),
      price: Number(r.price),
      verified: r.verified === true,
      shopId: r.shop_id,
      sourceUrl: r.source_url ?? null,
    }))

    // Latest approved offer per shop
    const latestByShop = new Map()
    for (let i = prodReports.length - 1; i >= 0; i--) {
      const r = prodReports[i]
      if (!latestByShop.has(r.shop_id)) {
        latestByShop.set(r.shop_id, {
          reportId: r.id,
          shopId: r.shop_id,
          price: Number(r.price),
          stock: r.stock_status ?? 'In Stock',
          warranty: r.warranty ?? 'Official Warranty',
          reportDate: new Date(r.reported_at).toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
          }),
          reportedAt: r.reported_at,
          verified: r.verified === true,
          sourceUrl: r.source_url ?? null,
        })
      }
    }

    const shopPrices = Array.from(latestByShop.values())
    const stats = calculatePriceStats(chronologicalObs)
    const shopPricesOnly = shopPrices.map(sp => sp.price)
    const currentAvg =
      shopPricesOnly.length > 0
        ? Math.round(shopPricesOnly.reduce((s, v) => s + v, 0) / shopPricesOnly.length)
        : 0
    const currentLowest = shopPricesOnly.length > 0 ? Math.min(...shopPricesOnly) : 0
    const currentHighest = shopPricesOnly.length > 0 ? Math.max(...shopPricesOnly) : 0

    const marketStatus = evaluateMarketStatus(
      stats
        ? { ...stats, current: currentLowest || stats.current, average: currentAvg || stats.average }
        : null
    )
    const forecast = generatePriceForecast(chronologicalObs, '1y')
    const verifiedRecordCount = prodReports.filter(r => r.verified === true).length
    const latestReport = prodReports[prodReports.length - 1] ?? null

    // Monthly buckets for compact charts
    const monthly = new Map()
    for (const r of prodReports) {
      const mk = new Date(r.reported_at).toLocaleDateString('en-US', {
        month: 'short',
        year: 'numeric',
      })
      if (!monthly.has(mk)) monthly.set(mk, [])
      monthly.get(mk).push(Number(r.price))
    }
    const priceHistory = Array.from(monthly.entries()).map(([month, arr]) => ({
      month,
      avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
    }))

    return {
      ...product,
      avgPrice: currentAvg,
      lowestPrice: currentLowest,
      highestPrice: currentHighest,
      historicalMin: stats?.min ?? 0,
      historicalMax: stats?.max ?? 0,
      historicalAvg: stats?.average ?? 0,
      changeBDT: stats?.changeBDT ?? 0,
      change30d: stats?.changePct ?? 0,
      observationCount: chronologicalObs.length,
      verifiedRecordCount,
      insufficientHistory: chronologicalObs.length < minForecastPoints,
      marketStatus: marketStatus?.status ?? 'Insufficient Data',
      marketStatusVariant: marketStatus?.variant ?? 'default',
      forecastAvailable: forecast.available,
      forecastRange: forecast.available ? forecast.estimatedRange : null,
      lastUpdatedAt: latestReport?.reported_at ?? null,
      lastSourceUrl: latestReport?.source_url ?? null,
      shopPrices,
      priceHistory,
      approvedObservations: chronologicalObs,
    }
  })
}

/**
 * Evaluate potential deals automatically from approved shop prices compared
 * against each product's current market average.
 * Never labels unverified prices as verified deals.
 */
export function evaluatePotentialDealsFromMetrics(
  computedProducts = [],
  existingDeals = [],
  thresholdPct = 10
) {
  const existingByPair = new Map(
    existingDeals.map(d => [`${d.product_id}::${d.shop_id}`, d])
  )

  const candidates = []

  for (const prod of computedProducts) {
    if (!prod.avgPrice || prod.avgPrice <= 0 || !Array.isArray(prod.shopPrices)) continue

    for (const sp of prod.shopPrices) {
      const savingsBDT = prod.avgPrice - sp.price
      const discountPct = Number(((savingsBDT / prod.avgPrice) * 100).toFixed(1))

      // Flag deals below market average (either >= thresholdPct OR any notable discount >= 3%)
      if (discountPct < 3) continue

      const existing = existingByPair.get(`${prod.id}::${sp.shopId}`)
      const isSourceVerified = sp.verified === true

      candidates.push({
        id: existing?.id ?? `auto-deal-${prod.id}-${sp.shopId}`,
        product_id: prod.id,
        shop_id: sp.shopId,
        price_report_id: sp.reportId ?? null,
        productName: prod.name,
        category: prod.category,
        reported_price: sp.price,
        reference_average: prod.avgPrice,
        savings_bdt: savingsBDT,
        discount_pct: discountPct,
        isExceptional: discountPct >= thresholdPct,
        status: existing?.status ?? 'pending',
        // Crucial rule: never mark deal verified unless underlying report IS verified AND approved
        verified: isSourceVerified && (existing?.status === 'approved' ? existing?.verified === true : false),
        sourceVerified: isSourceVerified,
        expires_at: existing?.expires_at ?? null,
        notes: existing?.notes ?? '',
        reportDate: sp.reportDate,
      })
    }
  }

  return candidates.sort((a, b) => b.discount_pct - a.discount_pct)
}
