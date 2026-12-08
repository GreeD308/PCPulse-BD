import test from 'node:test'
import assert from 'node:assert/strict'

import {
  recomputeAllProductMetrics,
  evaluatePotentialDealsFromMetrics,
} from '../src/utils/adminAutomation.js'
import { buildDealsDataset, filterDeals } from '../src/utils/dealsAnalysis.js'
import {
  calculatePriceStats,
  generatePriceForecast,
  MIN_FORECAST_POINTS,
} from '../src/utils/priceAnalysis.js'
import {
  validatePriceValue,
  validatePriceReportInput,
  validateEvidenceFile,
} from '../src/utils/validation.js'
import {
  calculateBuildTotals,
  evaluateBudget,
  checkBasicCompatibility,
} from '../src/utils/pcBuilderUtils.js'
import { fetchCatalogData } from '../src/services/catalogService.js'
import { fetchDashboardOverview } from '../src/services/dashboardService.js'
import { submitPriceReport } from '../src/services/priceReportService.js'
import { createPriceAlert } from '../src/services/priceAlertService.js'
import {
  createAdminPriceRecord,
  reviewAdminDeal,
} from '../src/services/adminPanelService.js'

function createMockSupabase(tableHandlers) {
  const insertedCalls = []

  const buildChain = (tableName, initialAction = 'select') => {
    const state = {
      tableName,
      action: initialAction,
      payload: null,
      filters: {},
    }

    const resolveResult = () => {
      const handler = tableHandlers[state.tableName]
      if (!handler) return { data: [], error: null }
      if (typeof handler === 'function') {
        return handler(state)
      }
      return handler
    }

    const chain = {
      select() {
        return chain
      },
      insert(payload) {
        state.action = 'insert'
        state.payload = payload
        insertedCalls.push({ table: state.tableName, payload })
        return chain
      },
      update(payload) {
        state.action = 'update'
        state.payload = payload
        return chain
      },
      upsert(payload) {
        state.action = 'upsert'
        state.payload = payload
        insertedCalls.push({ table: state.tableName, payload })
        return chain
      },
      eq(col, val) {
        state.filters[col] = val
        return chain
      },
      order() {
        return chain
      },
      limit() {
        return chain
      },
      range() {
        return chain
      },
      gte() {
        return chain
      },
      lte() {
        return chain
      },
      single() {
        return Promise.resolve(resolveResult())
      },
      maybeSingle() {
        return Promise.resolve(resolveResult())
      },
      then(resolve, reject) {
        return Promise.resolve(resolveResult()).then(resolve, reject)
      },
    }

    return chain
  }

  return {
    insertedCalls,
    from(tableName) {
      return buildChain(tableName)
    },
  }
}

test('only approved price_reports count in public product averages and lowest prices', () => {
  const products = [
    {
      id: 'prod-1',
      slug: 'ryzen-5-7600',
      name: 'AMD Ryzen 5 7600',
      brand: 'AMD',
      model: 'Ryzen 5 7600',
      category: 'CPU',
      specs: '6C/12T AM5',
    },
  ]

  const reports = [
    {
      id: 'r1',
      product_id: 'prod-1',
      shop_id: 'shop-a',
      price: 24000,
      status: 'approved',
      verified: true,
      reported_at: '2026-10-01T10:00:00Z',
    },
    {
      id: 'r2',
      product_id: 'prod-1',
      shop_id: 'shop-b',
      price: 22000,
      status: 'approved',
      verified: false,
      reported_at: '2026-10-15T10:00:00Z',
    },
    {
      id: 'r3-pending',
      product_id: 'prod-1',
      shop_id: 'shop-c',
      price: 10000,
      status: 'pending',
      verified: false,
      reported_at: '2026-10-20T10:00:00Z',
    },
  ]

  const [computed] = recomputeAllProductMetrics(products, reports)
  assert.equal(computed.lowestPrice, 22000)
  assert.equal(computed.avgPrice, 23000)
  assert.equal(computed.observationCount, 2)
})

test('unverified offers cannot become verified deals in deal automation or admin review', async () => {
  const products = [
    {
      id: 'p1',
      name: 'RTX 4060',
      category: 'GPU',
      avgPrice: 40000,
      shopPrices: [
        {
          reportId: 'r-unverified',
          shopId: 's1',
          price: 33000,
          verified: false,
        },
      ],
    },
  ]

  const candidates = evaluatePotentialDealsFromMetrics(products, [], 10)
  assert.equal(candidates.length, 1)
  assert.equal(candidates[0].verified, false)

  const deals = buildDealsDataset(
    products,
    [{ name: 'Promo GPU', category: 'GPU', shop: 'Shop', currentPrice: 30000, averagePrice: 40000 }],
    [{ id: 's1', name: 'Shop 1' }]
  )
  assert.equal(deals.every(d => d.verified === false), true)
  assert.equal(filterDeals(deals, { verifiedStatus: 'verified' }).length, 0)

  const mockDb = createMockSupabase({
    deals: state => ({ data: state.payload, error: null }),
    admin_audit_logs: () => ({ data: {}, error: null }),
  })

  const reviewRes = await reviewAdminDeal(
    { ...candidates[0], sourceVerified: false },
    { decision: 'approved', verified: true, expiresAt: '' },
    { id: 'admin-1', email: 'admin@pcpulse.bd' },
    mockDb
  )
  assert.equal(reviewRes.error, null)
  assert.equal(reviewRes.data.verified, false)
})

test('forecast safely handles empty and insufficient datasets without throwing', () => {
  const emptyStats = calculatePriceStats([])
  assert.equal(emptyStats, null)

  const insufficientForecast = generatePriceForecast(
    [
      { date: '2026-09-01', price: 20000 },
      { date: '2026-10-01', price: 19500 },
    ],
    '6m'
  )
  assert.equal(insufficientForecast.available, false)
  assert.ok(insufficientForecast.actualPoints < MIN_FORECAST_POINTS)

  const sufficientForecast = generatePriceForecast(
    [
      { date: '2026-05-01', label: 'May', price: 25000 },
      { date: '2026-06-01', label: 'Jun', price: 24500 },
      { date: '2026-07-01', label: 'Jul', price: 24000 },
      { date: '2026-08-01', label: 'Aug', price: 23500 },
      { date: '2026-09-01', label: 'Sep', price: 23000 },
    ],
    '6m'
  )
  assert.equal(sufficientForecast.available, true)
  assert.ok(sufficientForecast.steps.length >= 1)
  assert.match(sufficientForecast.methodSummary, /Linear Trend/i)
})

test('validation rejects invalid BDT prices, invalid dates, and disallowed uploads', () => {
  assert.equal(validatePriceValue(50).valid, false)
  assert.equal(validatePriceValue(2500000).valid, false)
  assert.equal(validatePriceValue(42500.5).valid, false)
  assert.equal(validatePriceValue(42500).valid, true)

  const badReport = validatePriceReportInput({
    productId: '',
    shopId: 'shop-1',
    price: 50,
    stockStatus: 'InvalidStock',
  })
  assert.equal(badReport.valid, false)
  assert.ok(badReport.errors.productId)
  assert.ok(badReport.errors.price)
  assert.ok(badReport.errors.stockStatus)

  const badFile = validateEvidenceFile({
    name: 'payload.exe',
    type: 'application/x-msdownload',
    size: 1024,
  })
  assert.equal(badFile.valid, false)

  const validImg = validateEvidenceFile({
    name: 'receipt.png',
    type: 'image/png',
    size: 250_000,
  })
  assert.equal(validImg.valid, true)
})

test('PC builder totals, budget check, and socket compatibility rules work accurately', () => {
  const cpu = {
    id: 'c1',
    category: 'CPU',
    specs: 'AM5 6-Core',
    lowestPrice: 22000,
    avgPrice: 23000,
  }
  const mobo = {
    id: 'm1',
    category: 'Motherboard',
    specs: 'LGA1700 DDR5',
    lowestPrice: 18000,
    avgPrice: 19000,
  }

  const totals = calculateBuildTotals({ CPU: cpu, Motherboard: mobo })
  assert.equal(totals.totalLowest, 40000)
  assert.equal(totals.totalAverage, 42000)
  assert.equal(totals.selectedCount, 2)

  const budget = evaluateBudget(totals.totalLowest, 35000)
  assert.equal(budget.hasBudget, true)
  assert.equal(budget.withinBudget, false)
  assert.equal(budget.difference, 5000)

  const compat = checkBasicCompatibility({ CPU: cpu, Motherboard: mobo })
  assert.equal(compat.hasConcerns, true)
  assert.equal(compat.checkedRules.some(r => r.status === 'concern'), true)
})

test('services fail safely with zero mock data when Supabase client is null', async () => {
  const catalog = await fetchCatalogData(null)
  assert.equal(catalog.products.length, 0)
  assert.equal(catalog.shops.length, 0)
  assert.ok(catalog.error)

  const dash = await fetchDashboardOverview(null)
  assert.equal(dash.summaryStats.length, 0)
  assert.equal(dash.recentUpdates.length, 0)
  assert.ok(dash.error)

  const submit = await submitPriceReport(
    { productId: 'p1', shopId: 's1', price: 15000 },
    null,
    'user-1',
    null
  )
  assert.ok(submit.error)

  const alertRes = await createPriceAlert({ productId: 'p1', targetPrice: 12000, userId: 'u1' }, null)
  assert.ok(alertRes.error)
})

test('admin price creation inserts append-only record and audit log entry in Supabase', async () => {
  const mockDb = createMockSupabase({
    price_reports: state => ({
      data: { id: 'rep-new-1', ...state.payload },
      error: null,
    }),
    admin_audit_logs: state => ({
      data: { id: 'log-1', ...state.payload },
      error: null,
    }),
  })

  const res = await createAdminPriceRecord(
    {
      productId: 'prod-1',
      shopId: 'shop-1',
      price: 36500,
      stockStatus: 'In Stock',
      warranty: 'Official Warranty',
      reportedAt: '2026-12-08T12:00:00Z',
      sourceUrl: 'https://startech.com.bd/example',
      status: 'approved',
      verified: true,
      notes: 'Verified retail listing',
    },
    null,
    { id: 'admin-uuid', email: 'admin@pcpulse.bd' },
    mockDb
  )

  assert.equal(res.error, null)
  assert.equal(res.data.id, 'rep-new-1')
  assert.equal(mockDb.insertedCalls.some(c => c.table === 'price_reports'), true)
  assert.equal(mockDb.insertedCalls.some(c => c.table === 'admin_audit_logs'), true)
})

test('AI collector demo: targets respect scope/shop filters and simulation never invents unrelated data', async () => {
  const { buildScanTargets, simulateExtraction, summariseRun } = await import('../src/utils/aiCollectorDemo.js')
  const products = [
    { id: 'p1', name: 'CPU A', category: 'CPU', shopPrices: [{ shopId: 's1', price: 10000 }, { shopId: 's2', price: 10500 }] },
    { id: 'p2', name: 'GPU B', category: 'GPU', shopPrices: [{ shopId: 's1', price: 40000 }] },
  ]
  const shops = [{ id: 's1', name: 'Shop 1' }, { id: 's2', name: 'Shop 2' }]

  assert.equal(buildScanTargets(products, shops).length, 3)
  assert.equal(buildScanTargets(products, shops, { category: 'CPU' }).length, 2)
  assert.equal(buildScanTargets(products, shops, { disabledShopIds: ['s1'] }).length, 1)
  assert.equal(buildScanTargets(products, shops, { maxPages: 2 }).length, 2)

  const target = buildScanTargets(products, shops)[0]
  const seq = vals => { let i = 0; return () => vals[i++ % vals.length] }
  const err = simulateExtraction(target, seq([0.01, 0.5, 0.2]))
  assert.equal(err.status, 'error')
  const same = simulateExtraction(target, seq([0.3, 0.5]))
  assert.equal(same.status, 'unchanged')
  assert.equal(same.extractedPrice, 10000)
  const drop = simulateExtraction(target, seq([0.9, 0.5, 0.0, 0.9]), 4)
  assert.equal(drop.status, 'changed')
  assert.ok(drop.extractedPrice < 10000 && drop.extractedPrice >= 9000)
  assert.equal(drop.possibleDeal, true)
  assert.equal(drop.extractedPrice % 50, 0)

  const s = summariseRun([err, same, drop])
  assert.deepEqual([s.scanned, s.changed, s.unchanged, s.errors, s.deals, s.successRate], [3, 1, 1, 1, 1, 67])
})
