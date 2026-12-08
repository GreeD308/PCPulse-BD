import { useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Tag,
  Store,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Clock,
  Sparkles,
  RotateCcw,
  Search,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { formatBDT } from '../utils/format'
import { useCatalogData } from '../hooks'
import { buildDealsDataset, filterDeals } from '../utils/dealsAnalysis'

const DEAL_CATEGORIES = [
  'ALL',
  'GPU',
  'CPU',
  'RAM',
  'SSD',
  'HDD',
  'Motherboard',
  'PSU',
  'Monitor',
  'Case',
]

export default function BestDeals() {
  const { products, shops, deals: dbDeals, loading, error } = useCatalogData()

  const allDeals = useMemo(() => {
    const productMap = new Map(products.map(p => [p.id, p]))
    const shopMap = new Map(shops.map(s => [s.id, s.name]))
    const normalizedDbDeals = (dbDeals ?? []).map(d => {
      const prod = productMap.get(d.product_id)
      return {
        id: d.id,
        name: prod?.name ?? d.title ?? 'PC Component',
        category: prod?.category ?? 'GPU',
        specs: prod?.specs ?? d.notes ?? '',
        shop: shopMap.get(d.shop_id) ?? 'Tracked Retailer',
        currentPrice: Number(d.reported_price),
        averagePrice: Number(d.reference_average),
        reportDate: d.created_at ? String(d.created_at).slice(0, 10) : 'Approved Deal',
        verified: d.verified === true,
        stockStatus: 'Approved Deal',
      }
    })
    return buildDealsDataset(products, normalizedDbDeals, shops)
  }, [products, shops, dbDeals])

  const [selectedCategory, setSelectedCategory] = useState('ALL')
  const [maxBudget, setMaxBudget] = useState('')
  const [verifiedStatus, setVerifiedStatus] = useState('all')
  const [exceptionalOnly, setExceptionalOnly] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const filteredDeals = useMemo(
    () =>
      filterDeals(allDeals, {
        category: selectedCategory,
        maxBudget,
        verifiedStatus,
        exceptionalOnly,
        search: searchQuery,
      }),
    [allDeals, selectedCategory, maxBudget, verifiedStatus, exceptionalOnly, searchQuery]
  )

  const hasActiveFilters =
    selectedCategory !== 'ALL' ||
    maxBudget !== '' ||
    verifiedStatus !== 'all' ||
    exceptionalOnly ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setSelectedCategory('ALL')
    setMaxBudget('')
    setVerifiedStatus('all')
    setExceptionalOnly(false)
    setSearchQuery('')
  }

  const exceptionalCount = filteredDeals.filter(d => d.isExceptional).length
  const verifiedCount = filteredDeals.filter(d => d.verified === true).length
  const highestDiscount = filteredDeals.reduce(
    (max, d) => (d.savingsPct > max ? d.savingsPct : max),
    0
  )

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Best Deals & Lowest Reported Prices"
        subtitle="Lowest reported BDT offers compared against reference market averages across tracked components"
        actions={
          <div className="flex items-center gap-2">
            <Link to="/price-comparison">
              <Button variant="secondary" size="sm">
                Compare Shops
              </Button>
            </Link>
            <Link to="/">
              <Button variant="ghost" size="sm" leftIcon={<ArrowLeft size={14} />}>
                Dashboard
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Independent verification caution banner */}
      <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 flex items-start gap-3">
        <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <p className="font-semibold text-amber-300">
            Independent Verification Recommended for Unusually Low Prices
          </p>
          <p className="mt-1">
            Offers priced <strong>10% or more below reference average</strong> or marked{' '}
            <strong>Unverified</strong> may reflect expired promotions, open-box/grey-market units,
            or out-of-stock listings. Always confirm stock, warranty terms, and final BDT pricing
            directly with the retailer before purchasing.
          </p>
        </div>
      </div>

      {/* Summary metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <SummaryTile
          label="Matching Offers"
          value={`${filteredDeals.length}`}
          sub={`of ${allDeals.length} total tracked offers`}
          valueColor="var(--color-slate-100)"
        />
        <SummaryTile
          label="Exceptional Deals (≥10%)"
          value={`${exceptionalCount}`}
          sub="Priced ≥10% below ref. avg"
          valueColor="#fbbf24"
        />
        <SummaryTile
          label="Explicitly Verified"
          value={`${verifiedCount}`}
          sub="Source explicitly marked verified"
          valueColor="#34d399"
        />
        <SummaryTile
          label="Max Discount Shown"
          value={`${highestDiscount.toFixed(1)}%`}
          sub="Below comparable average"
          valueColor="#60a5fa"
        />
      </div>

      {/* Filters panel */}
      <Card>
        <CardBody className="space-y-4">
          {/* Category filter pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
            {DEAL_CATEGORIES.map(cat => {
              const isActive = selectedCategory === cat
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3 py-1.5 text-xs rounded-lg font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'bg-slate-800/80 text-slate-300 border-slate-700 hover:bg-slate-700 hover:text-white'
                  }`}
                >
                  {cat === 'ALL' ? 'All Categories' : cat}
                </button>
              )
            })}
          </div>

          {/* Budget, Verification Status, Exceptional toggle, Search */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
            <div className="lg:col-span-3">
              <label
                htmlFor="deals-search"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Search Product or Shop
              </label>
              <div className="relative">
                <Search
                  size={14}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
                />
                <input
                  id="deals-search"
                  type="text"
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  placeholder="e.g. RTX 4070, Star Tech…"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="deals-max-budget"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Maximum Budget (BDT)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  ৳
                </span>
                <input
                  id="deals-max-budget"
                  type="number"
                  min="0"
                  step="500"
                  value={maxBudget}
                  onChange={e => setMaxBudget(e.target.value)}
                  placeholder="Any budget"
                  className="w-full pl-7 pr-3 py-2 text-sm rounded-lg border outline-none font-mono"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
            </div>

            <div className="lg:col-span-3">
              <label
                htmlFor="deals-verified-filter"
                className="block text-xs font-medium text-slate-300 mb-1"
              >
                Verification Status
              </label>
              <select
                id="deals-verified-filter"
                value={verifiedStatus}
                onChange={e => setVerifiedStatus(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              >
                <option value="all">All Offers</option>
                <option value="verified">Verified Only</option>
                <option value="unverified">Unverified Only</option>
              </select>
            </div>

            <div className="lg:col-span-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => setExceptionalOnly(prev => !prev)}
                aria-pressed={exceptionalOnly}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  exceptionalOnly
                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/50'
                    : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
                }`}
              >
                <Sparkles size={13} />
                ≥10% Deals Only
              </button>

              {hasActiveFilters && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetFilters}
                  leftIcon={<RotateCcw size={13} />}
                >
                  Reset
                </Button>
              )}
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Deals Grid or Loading / Empty State */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-64 rounded-xl bg-slate-800/70 border border-slate-700" />
          ))}
        </div>
      ) : filteredDeals.length === 0 ? (
        <Card>
          <CardBody className="py-14 flex flex-col items-center justify-center text-center gap-3">
            <Tag size={32} className="text-slate-500" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-200">
                No deals match your current filters
              </p>
              <p className="text-xs text-slate-400">
                Try increasing your maximum BDT budget, switching categories, or clearing the verification filter.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={resetFilters}
              leftIcon={<RotateCcw size={13} />}
            >
              Reset All Filters
            </Button>
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredDeals.map(deal => (
            <DealCard key={deal.id} deal={deal} />
          ))}
        </div>
      )}
    </div>
  )
}

function DealCard({ deal }) {
  return (
    <Card
      hoverable
      className="flex flex-col justify-between overflow-hidden"
      style={{
        borderColor: deal.isExceptional ? 'rgba(245, 158, 11, 0.45)' : 'var(--color-slate-700)',
      }}
    >
      <CardBody className="flex-1 flex flex-col justify-between gap-4">
        <div className="space-y-3">
          {/* Top badges row */}
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <Badge variant="info" size="sm">
                {deal.category}
              </Badge>
              <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                {deal.sourceLabel}
              </span>
            </div>

            {deal.verified ? (
              <Badge variant="success" size="sm" className="gap-1">
                <ShieldCheck size={11} /> Verified
              </Badge>
            ) : (
              <Badge variant="warning" size="sm" className="gap-1">
                <ShieldAlert size={11} /> Unverified
              </Badge>
            )}
          </div>

          {/* Exceptional deal flag */}
          {deal.isExceptional && (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
              <Sparkles size={12} />
              Exceptional Deal ({deal.savingsPct}% below ref. avg)
            </div>
          )}

          {/* Product title & specs */}
          <div>
            <h3 className="text-sm font-semibold text-slate-100 leading-snug">
              {deal.name}
            </h3>
            {deal.specs && (
              <p className="text-xs text-slate-400 mt-1 line-clamp-2">{deal.specs}</p>
            )}
          </div>

          {/* Shop & report date */}
          <div className="flex items-center justify-between text-xs text-slate-400 pt-1">
            <span className="flex items-center gap-1.5 text-slate-200 font-medium">
              <Store size={13} className="text-blue-400 shrink-0" />
              {deal.shop}
            </span>
            <span className="flex items-center gap-1 text-[11px] text-slate-400">
              <Clock size={11} />
              {deal.reportDate}
            </span>
          </div>
        </div>

        {/* Pricing & verification caution */}
        <div className="space-y-3 pt-3 border-t border-slate-700/60">
          <div className="grid grid-cols-3 gap-2 items-end">
            <div>
              <span className="text-[10px] uppercase tracking-wide text-slate-400 block">
                Reported
              </span>
              <span className="text-base font-bold font-mono text-blue-300">
                {formatBDT(deal.price)}
              </span>
            </div>
            <div>
              <span className="text-[10px] uppercase tracking-wide text-slate-400 block">
                Ref. Avg
              </span>
              <span className="text-xs font-mono text-slate-400 line-through">
                {formatBDT(deal.referenceAverage)}
              </span>
            </div>
            <div className="text-right">
              <span className="text-[10px] uppercase tracking-wide text-slate-400 block">
                Savings
              </span>
              <span className="text-xs font-bold font-mono text-emerald-400">
                {formatBDT(deal.savingsBDT)} ({deal.savingsPct}%)
              </span>
            </div>
          </div>

          {(deal.isExceptional || !deal.verified) && (
            <div className="rounded-lg bg-amber-950/25 border border-amber-500/25 px-2.5 py-2 flex items-start gap-2 text-[11px] text-amber-200/90 leading-snug">
              <AlertTriangle size={13} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                {deal.isExceptional && !deal.verified
                  ? 'Unusually low & unverified report — verify stock and final price directly with the shop.'
                  : deal.isExceptional
                  ? 'Large discount (≥10% below average) — confirm unit condition and warranty with the shop.'
                  : 'Verification status is unconfirmed in source data — double-check with the retailer.'}
              </span>
            </div>
          )}

          <Link
            to={deal.productId ? `/products/${deal.productId}` : '/price-comparison'}
            className="w-full py-2 px-3 rounded-lg text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 hover:text-white border border-slate-700 transition-colors flex items-center justify-center gap-1.5"
          >
            {deal.productId ? 'View Product & Shop Table' : 'Compare Retailers'}{' '}
            <ArrowRight size={12} />
          </Link>
        </div>
      </CardBody>
    </Card>
  )
}

function SummaryTile({ label, value, sub, valueColor }) {
  return (
    <Card>
      <CardBody className="py-3">
        <p className="text-xs text-slate-400">{label}</p>
        <p className="text-2xl font-bold font-mono mt-0.5" style={{ color: valueColor }}>
          {value}
        </p>
        <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>
      </CardBody>
    </Card>
  )
}
