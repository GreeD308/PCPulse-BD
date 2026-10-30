/**
 * Reusable deals analysis & filtering utilities for Best Deals.
 *
 * Strictly distinguishes verified vs. unverified offers — an offer is ONLY
 * treated as verified if its source record explicitly has `verified === true`.
 */

export const EXCEPTIONAL_DISCOUNT_THRESHOLD_PCT = 10

/**
 * Build unified deal records from existing mock datasets (`PRODUCT_CATALOG` and `BEST_DEALS`).
 *
 * - For each product in `PRODUCT_CATALOG`, identifies its lowest reported shop offer
 *   and compares it against `product.avgPrice`.
 * - For each promotional highlight in `BEST_DEALS`, preserves its reported price and
 *   comparable `averagePrice` while strictly treating `verified` as `false` whenever
 *   `verified !== true` is missing from the source record.
 *
 * @param {Array} catalog
 * @param {Array} promoDeals
 * @param {Array} shops
 */
export function buildDealsDataset(catalog = [], promoDeals = [], shops = []) {
  const shopMap = new Map(shops.map(s => [s.id, s.name]))
  const deals = []

  for (const product of catalog) {
    if (!Array.isArray(product.shopPrices) || product.shopPrices.length === 0) continue

    const sortedOffers = [...product.shopPrices].sort((a, b) => a.price - b.price)
    const lowest = sortedOffers[0]
    const referenceAverage = Number(product.avgPrice)
    const price = Number(lowest.price)

    if (!Number.isFinite(price) || !Number.isFinite(referenceAverage) || referenceAverage <= 0) {
      continue
    }

    const savingsBDT = referenceAverage - price
    const savingsPct = Number(((savingsBDT / referenceAverage) * 100).toFixed(1))
    const isVerified = lowest.verified === true

    deals.push({
      id: `catalog-${product.id}`,
      productId: product.id,
      name: product.name,
      model: product.model,
      category: product.category,
      specs: product.specs,
      shop: shopMap.get(lowest.shopId) ?? lowest.shopId,
      price,
      referenceAverage,
      savingsBDT,
      savingsPct,
      isExceptional: savingsPct >= EXCEPTIONAL_DISCOUNT_THRESHOLD_PCT,
      reportDate: lowest.reportDate ?? 'Not specified',
      verified: isVerified,
      stockStatus: lowest.stock ?? 'Unknown',
      sourceLabel: 'Catalog Lowest',
    })
  }

  for (const deal of promoDeals) {
    const price = Number(deal.currentPrice)
    const referenceAverage = Number(deal.averagePrice)
    if (!Number.isFinite(price) || !Number.isFinite(referenceAverage) || referenceAverage <= 0) {
      continue
    }

    const savingsBDT = referenceAverage - price
    const savingsPct = Number(((savingsBDT / referenceAverage) * 100).toFixed(1))
    // Never mark verified unless explicitly `verified === true` in source data
    const isVerified = deal.verified === true

    deals.push({
      id: `promo-${deal.id}`,
      productId: null,
      name: deal.name,
      model: deal.name,
      category: deal.category,
      specs: deal.specs ?? '',
      shop: deal.shop,
      price,
      referenceAverage,
      savingsBDT,
      savingsPct,
      isExceptional: savingsPct >= EXCEPTIONAL_DISCOUNT_THRESHOLD_PCT,
      reportDate: deal.reportDate ?? 'Not recorded',
      verified: isVerified,
      stockStatus: deal.stockStatus ?? 'Unknown',
      sourceLabel: 'Promo Report',
    })
  }

  return deals.sort((a, b) => b.savingsPct - a.savingsPct || a.price - b.price)
}

/**
 * Filter deal records by category, maximum budget (BDT), verified status,
 * exceptional flag, and search query.
 *
 * @param {Array} deals
 * @param {object} filters
 */
export function filterDeals(
  deals,
  {
    category = 'ALL',
    maxBudget = '',
    verifiedStatus = 'all', // 'all' | 'verified' | 'unverified'
    exceptionalOnly = false,
    search = '',
  } = {}
) {
  const parsedBudget = Number(maxBudget)
  const hasMaxBudget = maxBudget !== '' && Number.isFinite(parsedBudget) && parsedBudget > 0
  const q = search.trim().toLowerCase()

  return deals.filter(deal => {
    if (category !== 'ALL' && deal.category !== category) return false
    if (hasMaxBudget && deal.price > parsedBudget) return false
    if (verifiedStatus === 'verified' && deal.verified !== true) return false
    if (verifiedStatus === 'unverified' && deal.verified === true) return false
    if (exceptionalOnly && !deal.isExceptional) return false
    if (
      q &&
      !deal.name.toLowerCase().includes(q) &&
      !deal.shop.toLowerCase().includes(q) &&
      !deal.category.toLowerCase().includes(q)
    ) {
      return false
    }
    return true
  })
}
