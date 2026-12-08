import { useState, useMemo, useEffect, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Search, RotateCcw, Calendar, PackageSearch, ArrowRight } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Button from '../components/ui/Button'
import MarketOverviewChart from '../components/dashboard/MarketOverviewChart'
import MarketMoversSection from '../components/dashboard/MarketMoversSection'
import HistoricalPriceChart from '../components/trends/HistoricalPriceChart'
import ForecastSection from '../components/trends/ForecastSection'
import BuyRecommendationCard from '../components/trends/BuyRecommendationCard'
import { TIME_PERIODS } from '../data/constants'
import { useCatalogData } from '../hooks'
import { fetchHistoricalObservations } from '../services/catalogService'
import { fetchDashboardOverview } from '../services/dashboardService'
import {
  filterHistoryByPeriod,
  calculatePriceStats,
  evaluateMarketStatus,
  generatePriceForecast,
  getBuyRecommendation,
  buildTrendExplanation,
} from '../utils/priceAnalysis'

export default function MarketTrends() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { products, loading: catalogLoading, error: catalogError } = useCatalogData()

  const [selectedProductId, setSelectedProductId] = useState('')
  const [selectedPeriod, setSelectedPeriod] = useState(
    searchParams.get('period') && TIME_PERIODS.some(t => t.id === searchParams.get('period'))
      ? searchParams.get('period')
      : '6m'
  )
  const [todayDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [searchQuery, setSearchQuery] = useState('')
  const [rawRecords, setRawRecords] = useState([])
  const [isLoading, setIsLoading] = useState(false)
  const [marketOverview, setMarketOverview] = useState({
    categoryTrends: [],
    chartCategories: [],
    marketMovers: [],
  })
  const loadingTimerRef = useRef(null)

  useEffect(() => {
    let active = true
    fetchDashboardOverview().then(res => {
      if (!active) return
      setMarketOverview({
        categoryTrends: res.categoryTrends ?? [],
        chartCategories: res.chartCategories ?? [],
        marketMovers: res.marketMovers ?? [],
      })
    })
    return () => {
      active = false
    }
  }, [])

  const effectiveProductId = useMemo(() => {
    if (products.length === 0) return ''
    if (selectedProductId && products.some(p => p.id === selectedProductId)) {
      return selectedProductId
    }
    const reqProd = searchParams.get('product')
    const match = reqProd
      ? products.find(p => p.id === reqProd || p.slug === reqProd)
      : null
    return match ? match.id : products[0].id
  }, [products, selectedProductId, searchParams])

  useEffect(() => {
    if (!effectiveProductId) return undefined
    let active = true
    fetchHistoricalObservations(effectiveProductId).then(res => {
      if (!active) return
      setRawRecords(res.records)
      loadingTimerRef.current = setTimeout(() => {
        if (active) setIsLoading(false)
      }, 120)
    })
    return () => {
      active = false
      if (loadingTimerRef.current) clearTimeout(loadingTimerRef.current)
    }
  }, [effectiveProductId, selectedPeriod])

  // Sync URL query params for shareable filters
  useEffect(() => {
    if (!effectiveProductId) return
    const next = new URLSearchParams()
    next.set('product', effectiveProductId)
    next.set('period', selectedPeriod)
    setSearchParams(next, { replace: true })
  }, [effectiveProductId, selectedPeriod, setSearchParams])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return products
    return products.filter(
      p =>
        p.name.toLowerCase().includes(q) ||
        p.model.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.brand.toLowerCase().includes(q)
    )
  }, [products, searchQuery])

  const activeProduct = useMemo(
    () => products.find(p => p.id === effectiveProductId) ?? products[0] ?? null,
    [products, effectiveProductId]
  )

  const activePeriodMeta =
    TIME_PERIODS.find(t => t.id === selectedPeriod) ?? TIME_PERIODS[2]

  // Run reusable analysis pipeline
  const analysis = useMemo(() => {
    if (!activeProduct) return null
    const refDate = rawRecords.length > 0 ? rawRecords[rawRecords.length - 1].date : todayDate
    const filteredRecords = filterHistoryByPeriod(rawRecords, selectedPeriod, refDate)
    const stats = calculatePriceStats(filteredRecords)
    const marketStatus = evaluateMarketStatus(stats)
    const forecast = generatePriceForecast(filteredRecords, selectedPeriod)
    const recommendation = getBuyRecommendation({ stats, marketStatus, forecast })
    const explanation = buildTrendExplanation({
      productName: activeProduct.model,
      periodLabel: activePeriodMeta.label,
      stats,
      marketStatus,
      forecast,
    })

    return {
      rawRecords,
      filteredRecords,
      stats,
      marketStatus,
      forecast,
      recommendation,
      explanation,
    }
  }, [activeProduct, rawRecords, todayDate, selectedPeriod, activePeriodMeta.label])

  const activeCategoryBrands = useMemo(() => {
    if (!activeProduct) return []
    return Array.from(
      new Set(
        products
          .filter(p => p.category === activeProduct.category && p.brand)
          .map(p => p.brand)
      )
    )
  }, [products, activeProduct])

  const handleSelectProduct = id => {
    setIsLoading(true)
    setSelectedProductId(id)
  }

  const handleSelectPeriod = periodId => {
    setIsLoading(true)
    setSelectedPeriod(periodId)
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Market Trends & Price Analysis"
        subtitle="Inspect historical hardware price trajectories, statistical baseline forecasts, and rule-based buying guidance"
        actions={
          <div className="flex items-center gap-2">
            {activeProduct && (
              <Link to={`/products/${activeProduct.id}`}>
                <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>
                  Product Details
                </Button>
              </Link>
            )}
            <Link to="/">
              <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={14} />}>
                Dashboard
              </Button>
            </Link>
          </div>
        }
      />

      {catalogError && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300">
          {catalogError}
        </div>
      )}

      {/* ── Product & Timeframe Controls ── */}
      <Card>
        <CardHeader
          title="Analyze a Component"
          subtitle="Choose a hardware product and timeframe to calculate historical stats and baseline projections"
        />
        <CardBody className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            {/* Search filter */}
            <div className="lg:col-span-4">
              <label
                htmlFor="trend-product-search"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Filter Product List
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                />
                <input
                  id="trend-product-search"
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="Search by GPU, CPU, model or brand…"
                  className="w-full pl-9 pr-8 py-2 text-sm rounded-lg border outline-none transition-colors"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-200)',
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-200 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <RotateCcw size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Product selector dropdown */}
            <div className="lg:col-span-4">
              <label
                htmlFor="trend-product-select"
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                Selected Product ({filteredProducts.length} available)
              </label>
              <select
                id="trend-product-select"
                value={effectiveProductId}
                onChange={e => handleSelectProduct(e.target.value)}
                disabled={filteredProducts.length === 0}
                className="w-full px-3 py-2 text-sm rounded-lg border outline-none transition-colors disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              >
                {filteredProducts.length === 0 ? (
                  <option value="">No matching products</option>
                ) : (
                  filteredProducts.map(p => (
                    <option key={p.id} value={p.id}>
                      [{p.category}] {p.model}
                      {p.observationCount < 5 ? ' (Limited Data)' : ''}
                    </option>
                  ))
                )}
              </select>
            </div>

            {/* Timeframe pill selector */}
            <div className="lg:col-span-4">
              <span className="block text-xs font-medium text-slate-300 mb-1.5 flex items-center gap-1.5">
                <Calendar size={12} className="text-blue-400" />
                Time Period
              </span>
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5" role="group" aria-label="Time period filter">
                {TIME_PERIODS.map(tp => {
                  const isActive = selectedPeriod === tp.id
                  return (
                    <button
                      key={tp.id}
                      type="button"
                      onClick={() => handleSelectPeriod(tp.id)}
                      aria-pressed={isActive}
                      className={`py-2 px-2 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-blue-600 text-white border-blue-500 shadow-sm shadow-blue-500/20'
                          : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
                      }`}
                    >
                      {tp.label}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>

          {/* Empty search match notice */}
          {searchQuery && filteredProducts.length === 0 && (
            <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-slate-300">
                <PackageSearch size={16} className="text-slate-400 shrink-0" />
                <span>
                  No catalog products match <strong>"{searchQuery}"</strong>. Showing last active selection below.
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setSearchQuery('')}
                leftIcon={<RotateCcw size={13} />}
              >
                Reset Filter
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* ── Analysis Workspace (Loading / Empty / Data) ── */}
      {catalogLoading || isLoading ? (
        <TrendsSkeleton />
      ) : analysis && analysis.filteredRecords.length === 0 ? (
        <div className="space-y-5">
          <HistoricalPriceChart
            product={activeProduct}
            records={[]}
            stats={null}
            periodLabel={activePeriodMeta.label}
          />
          <Card>
            <CardBody className="flex flex-col sm:flex-row items-center justify-between gap-4 py-5">
              <div className="space-y-1 text-center sm:text-left">
                <p className="text-sm font-semibold text-slate-200">
                  Analysis & Forecast Unavailable for {activePeriodMeta.label}
                </p>
                <p className="text-xs text-slate-400">
                  Market status, buying recommendation, and price estimates require at least one historical sample in the selected window.
                </p>
              </div>
              {selectedPeriod !== '1y' && (
                <Button size="sm" onClick={() => handleSelectPeriod('1y')}>
                  Switch to 1 Year
                </Button>
              )}
            </CardBody>
          </Card>
        </div>
      ) : analysis ? (
        <div className="space-y-6">
          {/* 1. Historical price line chart + current/min/max/avg + BDT & % change */}
          <HistoricalPriceChart
            product={activeProduct}
            records={analysis.filteredRecords}
            stats={analysis.stats}
            periodLabel={activePeriodMeta.label}
          />

          {/* 2. Market Status + Trend/Uncertainty explanation + Should I Buy Now? rules */}
          <BuyRecommendationCard
            stats={analysis.stats}
            marketStatus={analysis.marketStatus}
            recommendation={analysis.recommendation}
            explanation={analysis.explanation}
          />

          {/* 3. Future Price Estimate + Forecast Chart / Insufficient-data state */}
          <ForecastSection
            forecast={analysis.forecast}
            periodLabel={activePeriodMeta.label}
          />

          {/* 4. Tracked Brands for Selected Category in Supabase */}
          {activeProduct && activeCategoryBrands.length > 0 && (
            <Card>
              <CardHeader
                title={`Tracked ${activeProduct.category} Brands`}
                subtitle="Derived dynamically from active catalog products in Supabase"
              />
              <CardBody className="text-xs">
                <div className="flex flex-wrap gap-1.5">
                  {activeCategoryBrands.map(b => (
                    <span
                      key={b}
                      className="px-2.5 py-1 rounded-md bg-slate-800 border border-slate-700 text-slate-200 font-medium"
                    >
                      {b}
                    </span>
                  ))}
                </div>
              </CardBody>
            </Card>
          )}
        </div>
      ) : null}

      {/* ── Broader Market Index & Movers from Supabase ── */}
      <div className="pt-4 border-t border-slate-800 space-y-6">
        <div>
          <h2 className="text-base font-semibold text-slate-100">
            Market-Wide Category Index & Movers
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Category-level price averages calculated from approved price_reports in Supabase
          </p>
        </div>
        <MarketOverviewChart
          trends={marketOverview.categoryTrends}
          chartCategories={marketOverview.chartCategories}
        />
        <MarketMoversSection movers={marketOverview.marketMovers} />
      </div>
    </div>
  )
}

function TrendsSkeleton() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading market trend analysis">
      <Card>
        <CardBody className="space-y-4 py-6">
          <div className="h-5 w-56 rounded bg-slate-700/70" />
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="h-20 rounded-lg bg-slate-800/90 border border-slate-700/60" />
            ))}
          </div>
          <div className="h-[300px] rounded-lg bg-slate-800/70 border border-slate-700/50" />
        </CardBody>
      </Card>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="h-64 rounded-xl bg-slate-800/70 border border-slate-700/60" />
        <div className="h-64 rounded-xl bg-slate-800/70 border border-slate-700/60" />
      </div>
    </div>
  )
}
