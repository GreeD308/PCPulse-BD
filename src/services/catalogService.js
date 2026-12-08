/**
 * Catalog, Categories, Shop Directory, Approved Deals, and Historical Price Service.
 * Connects directly to Supabase (no mock data fallback).
 */

import { supabase, supabaseConfigError as configError } from '../lib/supabaseClient.js'

const supabaseConfigError = configError || 'Supabase client is not available.'
import { recomputeAllProductMetrics } from '../utils/adminAutomation.js'
import { fetchAllRows } from '../lib/supabaseQuery.js'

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

/**
 * Aggregate approved price_reports into normalized product/shop objects for public UI.
 */
export function normalizeSupabaseCatalog(productsRows = [], shopsRows = [], approvedReports = []) {
  const shops = shopsRows.map(s => ({
    id: s.id,
    slug: s.slug,
    name: s.name,
    shortName: s.short_name || s.name,
    city: s.city || 'Dhaka',
    address: s.address || '',
    contact: s.contact || '',
    websiteUrl: s.website_url || null,
    verified: s.verified === true,
    isActive: s.is_active !== false,
  }))

  const activeProducts = productsRows.map(prod => ({
    id: prod.id,
    slug: prod.slug,
    name: prod.name,
    brand: prod.brand,
    model: prod.model,
    category: prod.category,
    tier: prod.tier || 'Standard',
    specs: prod.specs || '',
    imageUrl: prod.image_url || '',
  }))

  const computedProducts = recomputeAllProductMetrics(
    activeProducts,
    approvedReports.filter(r => r.status === 'approved')
  )

  return { products: computedProducts, shops }
}

/**
 * Fetch active products, categories, shops, approved price_reports, and approved unexpired deals.
 */
export async function fetchCatalogData(client = supabase) {
  if (!client) {
    return {
      products: [],
      shops: [],
      categories: [],
      deals: [],
      error: supabaseConfigError,
    }
  }

  try {
    const [productsRes, shopsRes, categoriesRes, reportsRes, dealsRes] = await Promise.all([
      client.from('products').select('*').eq('is_active', true).order('name', { ascending: true }),
      client.from('shops').select('*').eq('is_active', true).order('name', { ascending: true }),
      client.from('categories').select('*').eq('is_active', true).order('sort_order', { ascending: true }),
      fetchAllRows(() =>
        client
          .from('price_reports')
          .select(
            'id, product_id, shop_id, price, stock_status, warranty, reported_at, status, verified, evidence_path, source_url'
          )
          .eq('status', 'approved')
          .order('reported_at', { ascending: false })
          .order('id', { ascending: true })
      ),
      client
        .from('deals')
        .select('*')
        .eq('status', 'approved')
        .order('discount_pct', { ascending: false }),
    ])

    const firstError =
      productsRes.error || shopsRes.error || categoriesRes.error || reportsRes.error || dealsRes.error
    if (firstError) throw firstError

    const { products, shops } = normalizeSupabaseCatalog(
      productsRes.data ?? [],
      shopsRes.data ?? [],
      reportsRes.data ?? []
    )

    const nowMs = Date.now()
    const activeDeals = (dealsRes.data ?? []).filter(
      d => !d.expires_at || new Date(d.expires_at).getTime() > nowMs
    )

    return {
      products,
      shops,
      categories: categoriesRes.data ?? [],
      deals: activeDeals,
      reports: reportsRes.data ?? [],
      error: null,
    }
  } catch (err) {
    return {
      products: [],
      shops: [],
      categories: [],
      deals: [],
      reports: [],
      error: err?.message || 'Failed to load catalog data from Supabase.',
    }
  }
}

/**
 * Fetch a single product by ID or slug.
 */
export async function fetchProductDetail(productIdOrSlug, client = supabase) {
  const result = await fetchCatalogData(client)
  if (result.error) {
    return { product: null, shops: [], error: result.error }
  }

  const product =
    result.products.find(p => p.id === productIdOrSlug || p.slug === productIdOrSlug) ?? null

  return {
    product,
    shops: result.shops,
    error: null,
  }
}

/**
 * Fetch Shop Directory enriched with approved and verified report counts.
 */
export async function fetchShopsDirectory(client = supabase) {
  const { products, shops, error } = await fetchCatalogData(client)
  if (error) {
    return { shops: [], error }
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

  return { shops: enriched, error: null }
}

/**
 * Fetch chronological approved historical price observations for Market Trends.
 */
export async function fetchHistoricalObservations(productIdOrSlug, client = supabase) {
  if (!client) {
    return { records: [], error: supabaseConfigError }
  }

  try {
    let targetId = productIdOrSlug
    if (!/^[0-9a-f-]{36}$/i.test(String(productIdOrSlug))) {
      const { data: prod } = await client
        .from('products')
        .select('id')
        .eq('slug', productIdOrSlug)
        .maybeSingle()
      if (prod?.id) targetId = prod.id
    }

    const { data, error } = await client
      .from('price_reports')
      .select('price, reported_at, verified, source_url')
      .eq('product_id', targetId)
      .eq('status', 'approved')
      .order('reported_at', { ascending: true })

    if (error) throw error

    const records = (data ?? []).map(r => ({
      date: String(r.reported_at).slice(0, 10),
      label: formatDisplayDate(r.reported_at),
      price: Number(r.price),
      verified: r.verified === true,
      sourceUrl: r.source_url ?? null,
    }))

    return { records, error: null }
  } catch (err) {
    return {
      records: [],
      error: err?.message || 'Failed to load historical price reports.',
    }
  }
}
