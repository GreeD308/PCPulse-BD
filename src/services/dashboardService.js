/**
 * Live Dashboard Service backed directly by Supabase queries.
 * Derives summary stats, category price index chart, market movers, best deals,
 * popular components, and recent updates strictly from approved Supabase records.
 */

import { supabase, supabaseConfigError as configError } from '../lib/supabaseClient.js'

const supabaseConfigError = configError || 'Supabase client is not available.'
import { fetchCatalogData } from './catalogService.js'

const CHART_PALETTE = [
  { key: 'GPU', name: 'GPU Avg', color: '#3b82f6', strokeWidth: 2.5 },
  { key: 'CPU', name: 'CPU Avg', color: '#10b981', strokeWidth: 2.5 },
  { key: 'RAM', name: 'RAM Avg', color: '#8b5cf6', strokeWidth: 2 },
  { key: 'SSD', name: 'SSD Avg', color: '#ec4899', strokeWidth: 2 },
  { key: 'Motherboard', name: 'Motherboard Avg', color: '#f59e0b', strokeWidth: 2 },
]

export async function fetchDashboardOverview(client = supabase) {
  if (!client) {
    return {
      summaryStats: [],
      categoryTrends: [],
      chartCategories: CHART_PALETTE,
      marketMovers: [],
      bestDeals: [],
      popularComponents: [],
      recentUpdates: [],
      shops: [],
      error: supabaseConfigError,
    }
  }

  try {
    const { products, shops, deals, reports: approvedReports, error: catalogError } =
      await fetchCatalogData(client)
    if (catalogError) throw new Error(catalogError)

    const productById = new Map(products.map(p => [p.id, p]))
    const shopById = new Map(shops.map(s => [s.id, s]))
    // All approved reports (newest first), enriched with product/shop names
    const reports = (approvedReports ?? []).map(r => ({
      ...r,
      products: productById.get(r.product_id) ?? null,
      shops: shopById.get(r.shop_id) ?? null,
    }))
    const shopMap = new Map(shops.map(s => [s.id, s.name]))
    const productMap = new Map(products.map(p => [p.id, p]))

    // 1. Summary Stats from live DB records
    const productsWithChange = products.filter(p => p.observationCount >= 2)
    const avgChangeNum =
      productsWithChange.length > 0
        ? productsWithChange.reduce((sum, p) => sum + p.change30d, 0) / productsWithChange.length
        : 0
    const avgChange = avgChangeNum.toFixed(1)

    const totalApprovedOffers = products.reduce(
      (sum, p) => sum + (p.shopPrices?.length ?? 0),
      0
    )
    const verifiedReportsCount = reports.filter(r => r.verified === true).length

    const summaryStats = [
      {
        id: 'stat-tracked-products',
        title: 'Tracked Products',
        value: String(products.length),
        change: `Across ${shops.length} active retailers`,
        changeType: 'increase',
        description: 'Active catalog components in Supabase',
        iconName: 'Package',
        accentColor: '#3b82f6',
        bgColor: 'rgba(59, 130, 246, 0.12)',
      },
      {
        id: 'stat-avg-price-change',
        title: 'Average Price Change',
        value: productsWithChange.length > 0 ? `${Number(avgChange) > 0 ? '+' : ''}${avgChange}%` : '—',
        change:
          productsWithChange.length > 0
            ? `Across ${productsWithChange.length} multi-record SKUs`
            : 'Need ≥2 historical records per SKU',
        changeType: Number(avgChange) <= 0 ? 'favorable' : 'neutral',
        description: 'Calculated from approved historical reports',
        iconName: 'TrendingDown',
        accentColor: '#10b981',
        bgColor: 'rgba(16, 185, 129, 0.12)',
      },
      {
        id: 'stat-active-deals',
        title: 'Approved Deals',
        value: String(deals.length),
        change: `${totalApprovedOffers} total approved shop quotes`,
        changeType: 'neutral',
        description: 'Approved deals in Supabase deals table',
        iconName: 'Tag',
        accentColor: '#f59e0b',
        bgColor: 'rgba(245, 158, 11, 0.12)',
      },
      {
        id: 'stat-price-reports',
        title: 'Approved Price Reports',
        value: String(reports.length),
        change: `${verifiedReportsCount} verified by admins`,
        changeType: 'increase',
        description: 'Preserved historical price records',
        iconName: 'FileCheck2',
        accentColor: '#8b5cf6',
        bgColor: 'rgba(139, 92, 246, 0.12)',
      },
    ]

    // 2. Category Trends over time from approved price_reports
    const bucketMap = new Map()
    const chronological = [...reports].sort(
      (a, b) => new Date(a.reported_at).getTime() - new Date(b.reported_at).getTime()
    )
    for (const r of chronological) {
      const cat = r.products?.category
      if (!CHART_PALETTE.some(c => c.key === cat)) continue
      const dt = new Date(r.reported_at)
      if (Number.isNaN(dt.getTime())) continue
      const monthKey = dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
      if (!bucketMap.has(monthKey)) bucketMap.set(monthKey, { month: monthKey })
      const entry = bucketMap.get(monthKey)
      if (!entry[cat]) entry[cat] = []
      entry[cat].push(Number(r.price))
    }

    const categoryTrends = Array.from(bucketMap.values()).map(b => {
      const point = { month: b.month }
      for (const c of CHART_PALETTE) {
        if (Array.isArray(b[c.key]) && b[c.key].length > 0) {
          point[c.key] = Math.round(b[c.key].reduce((s, v) => s + v, 0) / b[c.key].length)
        }
      }
      return point
    })

    // 3. Market Movers computed from products with >= 2 approved observations
    const marketMovers = products
      .filter(p => p.observationCount >= 2 && p.changeBDT !== 0)
      .sort((a, b) => Math.abs(b.change30d) - Math.abs(a.change30d))
      .slice(0, 8)
      .map(p => {
        const obs = p.approvedObservations ?? []
        const firstPrice = obs[0]?.price ?? p.avgPrice
        const lastPrice = obs[obs.length - 1]?.price ?? p.lowestPrice
        const bestShop = p.shopPrices?.[0]
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          direction: p.changeBDT < 0 ? 'down' : 'up',
          currentPrice: lastPrice,
          previousPrice: firstPrice,
          changeBDT: p.changeBDT,
          changePct: p.change30d,
          shop: bestShop ? shopMap.get(bestShop.shopId) ?? 'Tracked Shop' : 'Multiple Shops',
          note: `${p.observationCount} approved historical records`,
        }
      })

    // 4. Best Deals from approved Supabase `deals` table
    const bestDeals = deals.slice(0, 6).map(d => {
      const prod = productMap.get(d.product_id)
      const shopName = shopMap.get(d.shop_id) ?? 'Tracked Retailer'
      return {
        id: d.id,
        productId: d.product_id,
        name: prod?.name ?? 'PC Component',
        category: prod?.category ?? 'GPU',
        badge: d.verified ? 'Verified Deal' : 'Unverified Deal',
        shop: shopName,
        currentPrice: d.reported_price,
        averagePrice: d.reference_average,
        discountPct: Number(d.discount_pct),
        savingsBDT: d.savings_bdt,
        stockStatus: 'Approved Listing',
        specs: prod?.specs ?? '',
        verified: d.verified === true,
        iconType: String(prod?.category ?? 'other').toLowerCase(),
      }
    })

    // 5. Popular Components per category
    const popularCategories = ['CPU', 'GPU', 'RAM', 'SSD', 'Motherboard']
    const popularComponents = popularCategories.map(cat => {
      const catProds = products.filter(p => p.category === cat)
      const prices = catProds.map(p => p.lowestPrice).filter(v => v > 0)
      const minP = prices.length ? Math.min(...prices) : 0
      const maxP = prices.length ? Math.max(...prices) : 0

      return {
        category: cat,
        title: `${cat} Components`,
        description: `Approved ${cat} products tracked in Supabase`,
        trackedCount: catProds.length,
        priceRange:
          minP > 0 ? `৳${minP.toLocaleString('en-BD')} – ৳${maxP.toLocaleString('en-BD')}` : 'Awaiting price reports',
        dominantSocket: cat,
        topItems: catProds.slice(0, 4).map(p => ({
          id: p.id,
          model: p.model,
          price: p.lowestPrice || p.avgPrice,
          storesAvailable: p.shopPrices?.length ?? 0,
          trend: p.change30d,
          benchmark: p.tier || p.brand,
        })),
      }
    })

    // 6. Recent Price Updates
    const recentUpdates = reports.slice(0, 12).map(r => ({
      id: r.id,
      productId: r.product_id,
      productName: r.products?.name ?? 'Unknown Product',
      category: r.products?.category ?? 'Component',
      shop: r.shops?.name ?? 'Unknown Shop',
      currentPrice: r.price,
      previousPrice: r.price,
      delta: 0,
      timestamp: new Date(r.reported_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      source: r.verified ? 'Verified Report' : 'Approved Unverified Report',
      verified: r.verified === true,
    }))

    return {
      summaryStats,
      categoryTrends,
      chartCategories: CHART_PALETTE,
      marketMovers,
      bestDeals,
      popularComponents,
      recentUpdates,
      shops,
      error: null,
    }
  } catch (err) {
    return {
      summaryStats: [],
      categoryTrends: [],
      chartCategories: CHART_PALETTE,
      marketMovers: [],
      bestDeals: [],
      popularComponents: [],
      recentUpdates: [],
      shops: [],
      error: err?.message || 'Failed to load dashboard overview from Supabase.',
    }
  }
}
