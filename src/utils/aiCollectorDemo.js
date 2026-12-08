/**
 * AI Price Collector — DEMO simulation helpers.
 *
 * No AI provider is connected yet. These helpers SIMULATE what an AI extraction
 * step would return for a shop product page, based on the latest approved price.
 * Simulated results are never written to the database.
 */

export const AI_COLLECTOR_SETTINGS_KEY = 'ai_collector_config'

export const DEFAULT_AI_COLLECTOR_CONFIG = {
  enabled: false,
  intervalMinutes: 360,
  provider: 'gemini',
  model: 'gemini-flash',
  requireApproval: true,
  maxPagesPerRun: 60,
  dealThresholdPct: 4,
  disabledShopIds: [],
}

export const INTERVAL_OPTIONS = [
  { value: 1, label: 'Every 1 minute (demo)' },
  { value: 30, label: 'Every 30 minutes' },
  { value: 360, label: 'Every 6 hours' },
  { value: 720, label: 'Every 12 hours' },
  { value: 1440, label: 'Every 24 hours' },
]

export const PROVIDER_OPTIONS = [
  { value: 'gemini', label: 'Google Gemini (free tier)', models: ['gemini-flash', 'gemini-pro'] },
  { value: 'groq', label: 'Groq (free tier)', models: ['llama-3.1-8b-instant', 'gpt-oss-120b'] },
]

const ERROR_REASONS = [
  'Price element not found (page layout changed)',
  'HTTP 404 — product page moved',
  'Request timed out after 10s',
  'Product shown as discontinued',
]

const roundTo50 = v => Math.max(100, Math.round(v / 50) * 50)

/**
 * Build the list of (product, shop) pages a run would visit.
 */
export function buildScanTargets(products = [], shops = [], { category = 'ALL', disabledShopIds = [], maxPages = 60 } = {}) {
  const shopName = new Map(shops.map(s => [s.id, s.name]))
  const shopUrl = new Map(shops.map(s => [s.id, s.websiteUrl || s.website_url || null]))
  const targets = []
  for (const p of products) {
    if (category !== 'ALL' && p.category !== category) continue
    for (const sp of p.shopPrices ?? []) {
      if (disabledShopIds.includes(sp.shopId)) continue
      targets.push({
        key: `${p.id}:${sp.shopId}`,
        productId: p.id,
        productName: p.name,
        category: p.category,
        shopId: sp.shopId,
        shopName: shopName.get(sp.shopId) ?? 'Shop',
        sourceUrl: shopUrl.get(sp.shopId),
        currentPrice: Number(sp.price),
      })
    }
  }
  return targets.slice(0, Math.max(1, maxPages))
}

/**
 * Simulate one AI extraction result for a target page.
 * @param {object} target from buildScanTargets
 * @param {() => number} rand random source (injectable for tests)
 */
export function simulateExtraction(target, rand = Math.random, dealThresholdPct = 4) {
  const roll = rand()
  const confidence = Number((0.82 + rand() * 0.17).toFixed(2))

  if (roll < 0.07) {
    return {
      ...target,
      status: 'error',
      error: ERROR_REASONS[Math.floor(rand() * ERROR_REASONS.length)],
      confidence: 0,
    }
  }

  if (roll < 0.6) {
    return {
      ...target,
      status: 'unchanged',
      extractedPrice: target.currentPrice,
      changePct: 0,
      confidence,
      stock: 'In Stock',
    }
  }

  // Changed: between -7% and +4%
  const pct = -0.07 + rand() * 0.11
  let extracted = roundTo50(target.currentPrice * (1 + pct))
  if (extracted === target.currentPrice) extracted += 50
  const changePct = Number((((extracted - target.currentPrice) / target.currentPrice) * 100).toFixed(1))

  return {
    ...target,
    status: 'changed',
    extractedPrice: extracted,
    changePct,
    confidence,
    stock: rand() < 0.15 ? 'Limited Stock' : 'In Stock',
    possibleDeal: changePct <= -Math.abs(dealThresholdPct),
  }
}

/**
 * Summarise a finished run.
 */
export function summariseRun(results = []) {
  const changed = results.filter(r => r.status === 'changed').length
  const unchanged = results.filter(r => r.status === 'unchanged').length
  const errors = results.filter(r => r.status === 'error').length
  const deals = results.filter(r => r.possibleDeal).length
  const scanned = results.length
  return {
    scanned,
    changed,
    unchanged,
    errors,
    deals,
    successRate: scanned ? Math.round(((scanned - errors) / scanned) * 100) : 0,
  }
}
