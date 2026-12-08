/**
 * 2-Year Historical Price Observations (Q1 2025 – Q4 2026) for Market Trends.
 * Built directly from MARKET_DATASET_2YR quarterly benchmarks with intermediate
 * monthly & bi-weekly checkpoints so 30D, 3M, 6M, 1Y, and 2Y filters all operate
 * cleanly on accurate trajectories.
 */

import { PRODUCT_CATALOG } from './productCatalog.js'
import { MARKET_DATASET_2YR, QUARTER_ORDER } from './marketDataset2Yr.js'

export const REFERENCE_DATE = '2026-12-01'

export const TIME_PERIODS = [
  { id: '30d', label: '30 Days', shortLabel: '30D', days: 30 },
  { id: '3m', label: '3 Months', shortLabel: '3M', days: 90 },
  { id: '6m', label: '6 Months', shortLabel: '6M', days: 180 },
  { id: '1y', label: '1 Year', shortLabel: '1Y', days: 365 },
  { id: '2y', label: '2 Years', shortLabel: '2Y', days: 730 },
]

function roundPrice(v) {
  return Math.max(100, Math.round(v / 50) * 50)
}

function buildProductObservations(quarterlyPrices) {
  const validQuarters = QUARTER_ORDER.filter(
    q => quarterlyPrices[q.key] !== null && quarterlyPrices[q.key] !== undefined
  )

  const records = []
  for (let i = 0; i < validQuarters.length; i++) {
    const curr = validQuarters[i]
    const currPrice = quarterlyPrices[curr.key]
    records.push({
      date: curr.date,
      label: curr.label,
      price: currPrice,
    })

    // Add mid-quarter interpolated sample between consecutive valid quarters
    if (i < validQuarters.length - 1) {
      const next = validQuarters[i + 1]
      const nextPrice = quarterlyPrices[next.key]
      const midMs = (new Date(curr.date).getTime() + new Date(next.date).getTime()) / 2
      const midDate = new Date(midMs)
      const iso = midDate.toISOString().slice(0, 10)
      const lbl = midDate.toLocaleDateString('en-US', { month: 'short', year: '2-digit' })
      records.push({
        date: iso,
        label: lbl,
        price: roundPrice((currPrice + nextPrice) / 2),
      })
    }
  }

  // Add recent Q4 2026 checkpoints inside the final 30 days leading to Q4 benchmark
  const q3 = quarterlyPrices['2026_Q3']
  const q4 = quarterlyPrices['2026_Q4']
  if (q4 !== null && q4 !== undefined) {
    const base = q3 ?? q4
    const delta = q4 - base
    const recentCheckpoints = [
      { date: '2026-11-02', label: 'Nov 02', factor: 0.72 },
      { date: '2026-11-09', label: 'Nov 09', factor: 0.82 },
      { date: '2026-11-16', label: 'Nov 16', factor: 0.90 },
      { date: '2026-11-23', label: 'Nov 23', factor: 0.96 },
      { date: '2026-11-30', label: 'Nov 30', factor: 1.0 },
    ]
    for (const cp of recentCheckpoints) {
      records.push({
        date: cp.date,
        label: cp.label,
        price: roundPrice(base + delta * cp.factor),
      })
    }
  }

  // Deduplicate by date & sort ascending
  const byDate = new Map()
  for (const r of records) {
    byDate.set(r.date, r)
  }
  return Array.from(byDate.values()).sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()
  )
}

export const HISTORICAL_PRICE_RECORDS = Object.fromEntries(
  PRODUCT_CATALOG.map(p => [p.id, buildProductObservations(p.quarterlyPrices)])
)

export const MARKET_META = MARKET_DATASET_2YR.metadata
export const CATEGORY_MARKET_META = Object.fromEntries(
  Object.entries(MARKET_DATASET_2YR.categories).map(([cat, info]) => [
    cat,
    {
      brands: info.brands,
      fluctuationSummary: info.fluctuation_summary,
    },
  ])
)

export function getTrendProducts() {
  return PRODUCT_CATALOG.map(p => ({
    ...p,
    observationCount: (HISTORICAL_PRICE_RECORDS[p.id] ?? []).length,
  }))
}

export function getHistoricalRecordsForProduct(productId) {
  return HISTORICAL_PRICE_RECORDS[productId] ?? []
}
