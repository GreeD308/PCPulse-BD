/**
 * Comprehensive Bangladesh PC Hardware Catalog derived from the 2-year
 * Q1 2025 – Q4 2026 market benchmark dataset.
 *
 * NOTICE: Prices represent compiled benchmark demonstration data in BDT,
 * not live retailer feeds.
 */

import { MARKET_DATASET_2YR, QUARTER_ORDER } from './marketDataset2Yr.js'

export const BD_SHOPS = [
  { id: 'startech', name: 'Star Tech', shortName: 'Star Tech', city: 'Dhaka' },
  { id: 'ryans', name: 'Ryans Computers', shortName: 'Ryans', city: 'Dhaka' },
  { id: 'techland', name: 'Tech Land BD', shortName: 'Tech Land', city: 'Dhaka' },
  { id: 'ucc', name: 'UCC BD', shortName: 'UCC', city: 'Dhaka' },
  { id: 'ultratech', name: 'UltraTech BD', shortName: 'UltraTech', city: 'Dhaka' },
  { id: 'skyland', name: 'Skyland Computer BD', shortName: 'Skyland', city: 'Dhaka' },
]

export const FILTER_CATEGORIES = [
  'All',
  'CPU',
  'GPU',
  'RAM',
  'SSD',
  'HDD',
  'Motherboard',
  'PSU',
  'Monitor',
  'Case',
]

export const SORT_OPTIONS = [
  { value: 'price-asc', label: 'Lowest Price' },
  { value: 'price-desc', label: 'Highest Price' },
  { value: 'drop-desc', label: 'Biggest Price Drop' },
  { value: 'name-asc', label: 'Name A–Z' },
]

const SHOP_MULTIPLIERS = [
  { shopId: 'startech', offset: -0.03, verified: true, date: '28 Nov 2026', stock: 'In Stock' },
  { shopId: 'ryans', offset: -0.015, verified: true, date: '27 Nov 2026', stock: 'In Stock' },
  { shopId: 'techland', offset: 0.0, verified: true, date: '28 Nov 2026', stock: 'In Stock' },
  { shopId: 'ucc', offset: 0.018, verified: true, date: '26 Nov 2026', stock: 'Limited Stock' },
  { shopId: 'ultratech', offset: 0.025, verified: false, date: '24 Nov 2026', stock: 'In Stock' },
]

function roundToNearest50(val) {
  return Math.max(100, Math.round(val / 50) * 50)
}

function buildCatalog() {
  const list = []
  let idx = 0

  for (const [category, catData] of Object.entries(MARKET_DATASET_2YR.categories)) {
    for (const item of catData.items) {
      const q4Price = item.quarterly_prices_bdt['2026_Q4']
      const q3Price = item.quarterly_prices_bdt['2026_Q3']
      const displayName =
        category === 'CPU' ? `${item.brand} ${item.model}` : `${item.model} (${item.brand})`

      // Deterministic shop rotation & slight variance around Q4 2026 benchmark
      const shopPrices = SHOP_MULTIPLIERS.map((cfg, sIdx) => {
        const rotatedIdx = (sIdx + idx) % SHOP_MULTIPLIERS.length
        const shift = SHOP_MULTIPLIERS[rotatedIdx].offset
        // Make lowest shop offer occasionally unverified to represent realistic market submissions
        const isLowest = shift === -0.03
        const verified = isLowest && idx % 5 === 4 ? false : cfg.verified
        return {
          shopId: cfg.shopId,
          price: roundToNearest50(q4Price * (1 + shift)),
          stock: cfg.stock,
          warranty: category === 'Case' ? 'No Warranty' : category === 'PSU' ? '5–10 Years' : '3 Years',
          reportDate: cfg.date,
          verified,
        }
      })

      const pricesOnly = shopPrices.map(sp => sp.price)
      const lowestPrice = Math.min(...pricesOnly)
      const highestPrice = Math.max(...pricesOnly)

      const priceHistory = QUARTER_ORDER.filter(
        q => item.quarterly_prices_bdt[q.key] !== null && item.quarterly_prices_bdt[q.key] !== undefined
      ).map(q => ({
        month: q.label,
        avg: item.quarterly_prices_bdt[q.key],
      }))

      const change30d =
        q3Price && q3Price > 0
          ? Number((((q4Price - q3Price) / q3Price) * 100).toFixed(1))
          : 0

      list.push({
        id: item.id,
        slug: item.id,
        name: displayName,
        brand: item.brand,
        model: item.model,
        category,
        tier: item.tier,
        specs: item.specs,
        notes: item.notes ?? null,
        avgPrice: q4Price,
        lowestPrice,
        highestPrice,
        change30d,
        twoYearChangePct: item.two_yr_change_pct ?? null,
        quarterlyPrices: item.quarterly_prices_bdt,
        shopPrices,
        priceHistory,
      })

      idx++
    }
  }

  return list
}

export const PRODUCT_CATALOG = buildCatalog()

export const CATEGORY_BRAND_MAP = Object.fromEntries(
  Object.entries(MARKET_DATASET_2YR.categories).map(([cat, data]) => [cat, data.brands])
)

export function getProductById(id) {
  return PRODUCT_CATALOG.find(p => p.id === id || p.slug === id) ?? null
}

export function getShopById(shopId) {
  return (
    BD_SHOPS.find(s => s.id === shopId) ?? {
      id: shopId,
      name: shopId,
      shortName: shopId,
      city: 'Dhaka',
    }
  )
}
