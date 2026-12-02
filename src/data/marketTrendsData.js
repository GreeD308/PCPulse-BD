/**
 * Sample 1-year historical price observations for PCPulse BD Market Trends.
 *
 * Each product series covers Dec 2025 – Nov 2026 (~12 months) with denser
 * bi-weekly / weekly checkpoints in recent months so 30d, 3m, 6m, and 1y
 * filters all receive realistic historical observations.
 *
 * NOTICE: All prices, dates, and trends are simulated demonstration records
 * in Bangladeshi Taka (BDT). They are not live market quotes.
 */

import { PRODUCT_CATALOG } from './productCatalog.js'

export const REFERENCE_DATE = '2026-11-15'

export const TIME_PERIODS = [
  { id: '30d', label: '30 Days', shortLabel: '30D', days: 30 },
  { id: '3m', label: '3 Months', shortLabel: '3M', days: 90 },
  { id: '6m', label: '6 Months', shortLabel: '6M', days: 180 },
  { id: '1y', label: '1 Year', shortLabel: '1Y', days: 365 },
]

/**
 * Observation checkpoints from 1 year ago (Dec 2025) up to Nov 14, 2026.
 * 22 checkpoints total:
 * - Within 30d (since Oct 16, 2026): 6 checkpoints (Oct 18, Oct 24, Oct 30, Nov 04, Nov 09, Nov 14)
 * - Within 3m  (since Aug 17, 2026): 11 checkpoints
 * - Within 6m  (since May 19, 2026): 16 checkpoints
 * - Within 1y  (since Nov 15, 2025): 22 checkpoints
 */
const CHECKPOINTS = [
  { date: '2025-12-01', label: 'Dec 01, 25' },
  { date: '2026-01-05', label: 'Jan 05, 26' },
  { date: '2026-02-05', label: 'Feb 05, 26' },
  { date: '2026-03-05', label: 'Mar 05, 26' },
  { date: '2026-04-05', label: 'Apr 05, 26' },
  { date: '2026-05-05', label: 'May 05, 26' },
  { date: '2026-05-25', label: 'May 25, 26' },
  { date: '2026-06-15', label: 'Jun 15, 26' },
  { date: '2026-07-05', label: 'Jul 05, 26' },
  { date: '2026-07-25', label: 'Jul 25, 26' },
  { date: '2026-08-10', label: 'Aug 10, 26' },
  { date: '2026-08-25', label: 'Aug 25, 26' },
  { date: '2026-09-10', label: 'Sep 10, 26' },
  { date: '2026-09-25', label: 'Sep 25, 26' },
  { date: '2026-10-05', label: 'Oct 05, 26' },
  { date: '2026-10-12', label: 'Oct 12, 26' },
  { date: '2026-10-18', label: 'Oct 18' },
  { date: '2026-10-24', label: 'Oct 24' },
  { date: '2026-10-30', label: 'Oct 30' },
  { date: '2026-11-04', label: 'Nov 04' },
  { date: '2026-11-09', label: 'Nov 09' },
  { date: '2026-11-14', label: 'Nov 14' },
]

function buildSeries(prices) {
  return CHECKPOINTS.map((cp, idx) => ({
    date: cp.date,
    label: cp.label,
    price: prices[idx],
  }))
}

/**
 * Sample 1-year price observations keyed by product ID.
 * - prod-1 .. prod-18: Full 22-observation 1-year tracks.
 * - prod-19: Newly tracked SKU with only 3 observations (tests Insufficient Data for forecast).
 * - prod-20: Discontinued/unreported in last 90 days — 3 older observations in Jun–Jul 2026
 *            (tests Empty State in 30d/3m and Insufficient Data in 6m/1y).
 */
export const HISTORICAL_PRICE_RECORDS = {
  'prod-1': buildSeries([
    83500, 82900, 81800, 81000, 79800, 79200,
    78500, 78000, 77400, 76900, 76200, 75800,
    75100, 74500, 74100, 73800, 73400, 73100,
    72800, 72500, 72200, 71800,
  ]),
  'prod-2': buildSeries([
    43000, 42500, 42100, 41600, 41200, 40800,
    40600, 40500, 40200, 39900, 39700, 39500,
    39300, 39100, 38900, 38800, 38700, 38500,
    38400, 38300, 38200, 38000,
  ]),
  'prod-3': buildSeries([
    74500, 74000, 73200, 72800, 72200, 71900,
    71600, 71500, 71000, 70600, 70200, 69800,
    69400, 68900, 68400, 68000, 67800, 67500,
    67300, 67000, 66800, 66500,
  ]),
  'prod-4': buildSeries([
    104000, 104500, 105200, 105800, 106400, 107200,
    107800, 108500, 109000, 109200, 109600, 109900,
    110300, 110800, 111200, 111800, 112200, 112800,
    113500, 114200, 114800, 115600,
  ]),
  'prod-5': buildSeries([
    51200, 50800, 50200, 49600, 49000, 48400,
    48100, 47900, 47300, 46900, 46500, 46100,
    45800, 45400, 45100, 44900, 44700, 44600,
    44400, 44300, 44200, 43900,
  ]),
  'prod-6': buildSeries([
    32400, 32100, 31900, 32200, 32500, 32300,
    32000, 31600, 31900, 32200, 32400, 32100,
    31800, 31500, 31900, 32200, 32000, 31800,
    32100, 32300, 31900, 32000,
  ]),
  'prod-7': buildSeries([
    23800, 23400, 23100, 22700, 22300, 21900,
    21700, 21500, 21300, 21100, 21000, 20800,
    20700, 20500, 20400, 20300, 20300, 20200,
    20100, 20100, 20000, 19900,
  ]),
  'prod-8': buildSeries([
    42200, 42400, 42700, 43000, 43200, 43500,
    43800, 44000, 44200, 44300, 44500, 44700,
    44900, 45100, 45300, 45500, 45800, 46000,
    46300, 46600, 46900, 47200,
  ]),
  'prod-9': buildSeries([
    13200, 12900, 12700, 12400, 12200, 12000,
    11900, 11800, 11600, 11500, 11400, 11300,
    11200, 11100, 11000, 10950, 10900, 10850,
    10800, 10750, 10700, 10650,
  ]),
  'prod-10': buildSeries([
    13600, 13300, 13000, 12800, 12500, 12400,
    12300, 12200, 11900, 11700, 11500, 11300,
    11100, 11000, 10900, 10850, 10800, 10700,
    10650, 10600, 10550, 10500,
  ]),
  'prod-11': buildSeries([
    6200, 6100, 6050, 6000, 5900, 5850,
    5800, 5800, 5750, 5700, 5650, 5600,
    5550, 5500, 5500, 5450, 5450, 5400,
    5400, 5350, 5350, 5300,
  ]),
  'prod-12': buildSeries([
    19400, 19000, 18700, 18300, 18000, 17600,
    17400, 17200, 17000, 16800, 16600, 16500,
    16300, 16200, 16100, 16000, 15950, 15900,
    15850, 15800, 15700, 15600,
  ]),
  'prod-13': buildSeries([
    18200, 17900, 17500, 17200, 16900, 16700,
    16600, 16500, 16200, 15900, 15600, 15400,
    15100, 14900, 14700, 14600, 14500, 14400,
    14300, 14250, 14200, 14100,
  ]),
  'prod-14': buildSeries([
    24200, 23900, 23600, 23300, 23000, 22800,
    22600, 22500, 22200, 21900, 21700, 21500,
    21200, 21000, 20800, 20600, 20500, 20400,
    20300, 20250, 20200, 20100,
  ]),
  'prod-15': buildSeries([
    28000, 27800, 27600, 27500, 27600, 27400,
    27500, 27300, 26900, 26700, 26500, 26300,
    26000, 25800, 25600, 25500, 25400, 25350,
    25300, 25250, 25200, 25150,
  ]),
  'prod-16': buildSeries([
    14500, 14600, 14800, 14900, 15000, 15100,
    15150, 15200, 15250, 15300, 15350, 15400,
    15450, 15500, 15600, 15650, 15700, 15750,
    15800, 15900, 16000, 16150,
  ]),
  'prod-17': buildSeries([
    6500, 6450, 6400, 6350, 6300, 6250,
    6200, 6200, 6150, 6100, 6050, 6000,
    5900, 5850, 5800, 5750, 5700, 5700,
    5650, 5650, 5600, 5600,
  ]),
  'prod-18': buildSeries([
    42500, 42200, 41900, 41600, 41400, 41200,
    41100, 41000, 40800, 40500, 40200, 40000,
    39800, 39500, 39300, 39100, 39000, 38800,
    38700, 38600, 38500, 38400,
  ]),
  // Newly tracked SKU: only 3 recent observations (demonstrates insufficient-data forecast state)
  'prod-19': [
    { date: '2026-10-24', label: 'Oct 24', price: 9500 },
    { date: '2026-11-04', label: 'Nov 04', price: 9300 },
    { date: '2026-11-14', label: 'Nov 14', price: 9200 },
  ],
  // Sparse older tracking: 3 observations in Jun–Jul 2026, none in last 90 days
  // (demonstrates empty state for 30D/3M and insufficient-data forecast state for 6M/1Y)
  'prod-20': [
    { date: '2026-06-15', label: 'Jun 15, 26', price: 17200 },
    { date: '2026-07-05', label: 'Jul 05, 26', price: 17050 },
    { date: '2026-07-25', label: 'Jul 25, 26', price: 16900 },
  ],
}

/**
 * Helper to fetch full catalog metadata enriched with record counts.
 */
export function getTrendProducts() {
  return PRODUCT_CATALOG.map(p => ({
    ...p,
    observationCount: (HISTORICAL_PRICE_RECORDS[p.id] ?? []).length,
  }))
}

/**
 * Helper to retrieve raw historical records for a product ID.
 */
export function getHistoricalRecordsForProduct(productId) {
  return HISTORICAL_PRICE_RECORDS[productId] ?? []
}
