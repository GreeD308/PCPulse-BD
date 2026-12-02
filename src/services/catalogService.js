/**
 * Catalog, Shop Directory, and Historical Price Service.
 * Uses Supabase when configured; seamlessly falls back to local mock data in Demo Mode.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { PRODUCT_CATALOG, BD_SHOPS } from '../data/productCatalog.js'
import { HISTORICAL_PRICE_RECORDS } from '../data/marketTrendsData.js'

function formatDisplayDate(isoOrDate) {
  if (!isoOrDate) return 'Not specified'
  const dt = new Date(isoOrDate)
  if (Number.isNaN(dt.getTime())) return String(isoOrDate)
  return dt.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function toMonthKey(isoOrDate) {
  const dt = new Date(isoOrDate)
  if (Number.isNaN(dt.getTime())) return 'Unknown'
  return dt.toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
}

/**
 * Aggregate approved price_reports into the normalized product/shop shape used by the UI.
 */
export function normalizeSupabaseCatalog(productsRows = [], shopsRows = [], approvedReports = []) {
  const shops = shopsRows.map(s => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    shortName: s.short_name || s.name,
    city: s.city || 'Dhaka',
    websiteUrl: s.website_url || null,
    isActive: s.is_active !== false,
  }))

  const reportsByProduct = new Map()
  for (const r of approvedReports) {
    if (r.status !== 'approved') continue
    if (!reportsByProduct.has(r.product_id)) {
      reportsByProduct.set(r.product_id, [])
    }
    reportsByProduct.get(r.product_id).push(r)
  }

  const products = productsRows.map(prod => {
    const productReports = [...(reportsByProduct.get(prod.id) ?? [])].sort(
      (a, b) => new Date(b.reported_at).getTime() - new Date(a.reported_at).getTime()
    )

    // Latest approved price per shop
    const latestByShop = new Map()
    for (const r of productReports) {
      if (!latestByShop.has(r.shop_id)) {
        latestByShop.set(r.shop_id, {
          reportId: r.id,
          shopId: r.shop_id,
          price: r.price,
          stock: r.stock_status,
          warranty: r.warranty || 'Official Warranty',
          reportDate: formatDisplayDate(r.reported_at),
          reportedAt: r.reported_at,
          verified: r.verified === true,
          evidencePath: r.evidence_path || null,
        })
      }
    }

    const shopPrices = Array.from(latestByShop.values())
    const pricesOnly = shopPrices.map(sp => sp.price)
    const avgPrice =
      pricesOnly.length > 0
        ? Math.round(pricesOnly.reduce((sum, p) => sum + p, 0) / pricesOnly.length)
        : 0
    const lowestPrice = pricesOnly.length > 0 ? Math.min(...pricesOnly) : 0
    const highestPrice = pricesOnly.length > 0 ? Math.max(...pricesOnly) : 0

    // Monthly aggregate history from approved reports
    const monthlyBuckets = new Map()
    const chronological = [...productReports].sort(
      (a, b) => new Date(a.reported_at).getTime() - new Date(b.reported_at).getTime()
    )
    for (const r of chronological) {
      const mKey = toMonthKey(r.reported_at)
      if (!monthlyBuckets.has(mKey)) monthlyBuckets.set(mKey, [])
      monthlyBuckets.get(mKey).push(r.price)
    }

    const priceHistory = Array.from(monthlyBuckets.entries()).map(([month, vals]) => ({
      month,
      avg: Math.round(vals.reduce((a, b) => a + b, 0) / vals.length),
    }))

    // Compute 30d change from earliest vs latest report inside last 30 days
    let change30d = 0
    if (chronological.length >= 2) {
      const latest = chronological[chronological.length - 1]
      const cutoff = new Date(latest.reported_at).getTime() - 30 * 24 * 60 * 60 * 1000
      const recent = chronological.filter(r => new Date(r.reported_at).getTime() >= cutoff)
      const baseline = recent.length >= 2 ? recent[0] : chronological[chronological.length - 2]
      if (baseline.price > 0) {
        change30d = Number((((latest.price - baseline.price) / baseline.price) * 100).toFixed(1))
      }
    }

    const observationCount = productReports.length

    return {
      id: prod.id,
      slug: prod.slug,
      name: prod.name,
      brand: prod.brand,
      model: prod.model,
      category: prod.category,
      specs: prod.specs || '',
      avgPrice,
      lowestPrice,
      highestPrice,
      change30d,
      shopPrices,
      priceHistory,
      observationCount,
      approvedReports: chronological.map(r => ({
        date: String(r.reported_at).slice(0, 10),
        label: formatDisplayDate(r.reported_at),
        price: r.price,
      })),
    }
  })

  return { products, shops }
}

/**
 * Fetch active products, shops, and approved price reports.
 */
export async function fetchCatalogData(client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return {
      products: PRODUCT_CATALOG.map(p => ({
        ...p,
        slug: p.id,
        observationCount: (HISTORICAL_PRICE_RECORDS[p.id] ?? []).length,
      })),
      shops: BD_SHOPS.map(s => ({ ...s, slug: s.id, isActive: true })),
      isDemo: true,
      error: null,
    }
  }

  try {
    const [productsRes, shopsRes, reportsRes] = await Promise.all([
      client.from('products').select('*').eq('is_active', true).order('name', { ascending: true }),
      client.from('shops').select('*').eq('is_active', true).order('name', { ascending: true }),
      client
        .from('price_reports')
        .select('id, product_id, shop_id, price, stock_status, warranty, reported_at, status, verified, evidence_path')
        .eq('status', 'approved')
        .order('reported_at', { ascending: false }),
    ])

    const firstError = productsRes.error || shopsRes.error || reportsRes.error
    if (firstError) {
      throw firstError
    }

    const { products, shops } = normalizeSupabaseCatalog(
      productsRes.data ?? [],
      shopsRes.data ?? [],
      reportsRes.data ?? []
    )

    return {
      products,
      shops,
      isDemo: false,
      error: null,
    }
  } catch (err) {
    return {
      products: [],
      shops: [],
      isDemo: false,
      error: err?.message || 'Failed to load catalog from Supabase.',
    }
  }
}

/**
 * Fetch a single product by ID or slug.
 */
export async function fetchProductDetail(productIdOrSlug, client = supabase) {
  const result = await fetchCatalogData(client)
  if (result.error) {
    return { product: null, shops: [], isDemo: result.isDemo, error: result.error }
  }

  const product =
    result.products.find(p => p.id === productIdOrSlug || p.slug === productIdOrSlug) ?? null

  return {
    product,
    shops: result.shops,
    isDemo: result.isDemo,
    error: null,
  }
}

/**
 * Fetch Shop Directory enriched with approved and verified report counts.
 */
export async function fetchShopsDirectory(client = supabase) {
  const { products, shops, isDemo, error } = await fetchCatalogData(client)
  if (error) {
    return { shops: [], isDemo, error }
  }

  const statsByShop = new Map()
  for (const s of shops) {
    statsByShop.set(s.id, {
      ...s,
      trackedProducts: 0,
      verifiedCount: 0,
      lowestPriceWins: 0,
      avgReportedPrice: 0,
      _sum: 0,
    })
  }

  for (const prod of products) {
    const sorted = [...(prod.shopPrices ?? [])].sort((a, b) => a.price - b.price)
    const bestShopId = sorted[0]?.shopId

    for (const sp of prod.shopPrices ?? []) {
      const entry = statsByShop.get(sp.shopId)
      if (!entry) continue
      entry.trackedProducts += 1
      if (sp.verified === true) entry.verifiedCount += 1
      if (sp.shopId === bestShopId) entry.lowestPriceWins += 1
      entry._sum += sp.price
    }
  }

  const enriched = Array.from(statsByShop.values()).map(({ _sum, ...rest }) => ({
    ...rest,
    avgReportedPrice: rest.trackedProducts > 0 ? Math.round(_sum / rest.trackedProducts) : 0,
  }))

  return { shops: enriched, isDemo, error: null }
}

/**
 * Fetch chronological historical price observations for Market Trends.
 */
export async function fetchHistoricalObservations(productIdOrSlug, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return {
      records: HISTORICAL_PRICE_RECORDS[productIdOrSlug] ?? [],
      isDemo: true,
      error: null,
    }
  }

  try {
    const { data, error } = await client
      .from('price_reports')
      .select('price, reported_at')
      .eq('product_id', productIdOrSlug)
      .eq('status', 'approved')
      .order('reported_at', { ascending: true })

    if (error) throw error

    const records = (data ?? []).map(r => ({
      date: String(r.reported_at).slice(0, 10),
      label: formatDisplayDate(r.reported_at),
      price: r.price,
    }))

    return { records, isDemo: false, error: null }
  } catch (err) {
    return {
      records: [],
      isDemo: false,
      error: err?.message || 'Failed to load historical price reports.',
    }
  }
}
