import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import {
  ArrowLeft,
  Store,
  ShieldCheck,
  ShieldAlert,
  Clock,
  Cpu,
  Bell,
  ArrowRight,
  Info,
  Calendar,
  PlusCircle,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { formatBDT, formatPct } from '../utils/format'
import { useAuth } from '../context/authContextDef'
import { fetchProductDetail } from '../services/catalogService'
import { createPriceAlert } from '../services/priceAlertService'

export default function ProductDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user, isAuthenticated, isDemoMode } = useAuth()

  const [product, setProduct] = useState(null)
  const [shops, setShops] = useState([])
  const [isDemo, setIsDemo] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const [addedToBuilder, setAddedToBuilder] = useState(false)
  const [alertFeedback, setAlertFeedback] = useState(null)

  useEffect(() => {
    let active = true
    fetchProductDetail(id).then(res => {
      if (!active) return
      setProduct(res.product)
      setShops(res.shops)
      setIsDemo(res.isDemo)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [id])

  const resolveShopName = shopId =>
    shops.find(s => s.id === shopId)?.name ?? shopId

  const handleQuickAlert = async () => {
    if (!product) return
    setAlertFeedback(null)

    if (!isDemoMode && !isAuthenticated) {
      navigate('/auth')
      return
    }

    const defaultTarget = Math.max(100, Math.round((product.lowestPrice || product.avgPrice || 10000) * 0.95))
    const res = await createPriceAlert({
      productId: product.id,
      targetPrice: defaultTarget,
      userId: user?.id,
    })

    if (res.error) {
      setAlertFeedback({ type: 'error', text: res.error })
    } else {
      setAlertFeedback({
        type: 'success',
        text: `Alert created for ${formatBDT(defaultTarget)}.`,
      })
    }
  }

  if (loading) {
    return (
      <div className="space-y-6 max-w-7xl mx-auto pb-12 animate-pulse">
        <div className="h-12 w-72 rounded bg-slate-800" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-800/70 border border-slate-700" />
          ))}
        </div>
        <div className="h-72 rounded-xl bg-slate-800/70 border border-slate-700" />
      </div>
    )
  }

  if (error || !product) {
    return (
      <div className="space-y-6 max-w-4xl mx-auto pb-12">
        <PageHeader title={error ? 'Error Loading Product' : 'Product Not Found'} />
        <Card className="p-12 flex flex-col items-center justify-center gap-3">
          <p className="text-sm text-slate-400">
            {error || 'The product you are looking for does not exist in the catalog.'}
          </p>
          <Link to="/products">
            <Button variant="secondary" size="sm" leftIcon={<ArrowLeft size={14} />}>
              Back to Products
            </Button>
          </Link>
        </Card>
      </div>
    )
  }

  const {
    name,
    brand,
    model,
    category,
    specs,
    avgPrice,
    lowestPrice,
    highestPrice,
    change30d,
    shopPrices = [],
    priceHistory = [],
  } = product

  const isDrop = change30d < 0
  const isRise = change30d > 0
  const sortedShopPrices = [...shopPrices].sort((a, b) => a.price - b.price)
  const bestShopName = sortedShopPrices[0] ? resolveShopName(sortedShopPrices[0].shopId) : null

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title={name}
        subtitle={`${brand} • ${model} • ${category}`}
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<ArrowLeft size={14} />}
              onClick={() => navigate(-1)}
            >
              Back
            </Button>
            <Link to={`/submit-price?product=${product.id}`}>
              <Button variant="secondary" size="sm" leftIcon={<PlusCircle size={13} />}>
                Report Price
              </Button>
            </Link>
            <Link to={`/price-comparison?product=${product.id}`}>
              <Button size="sm" rightIcon={<ArrowRight size={13} />}>
                Full Comparison
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo && (
        <div className="rounded-lg border border-blue-500/20 bg-blue-950/30 px-4 py-2.5 flex items-center gap-2 text-xs text-blue-300">
          <Info size={14} className="shrink-0" />
          All prices and reports on this page are simulated demonstration data in BDT.
        </div>
      )}

      {/* Key Metrics Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Current Avg Price"
          value={avgPrice > 0 ? formatBDT(avgPrice) : '—'}
          sub="Across approved retailer reports"
          accent="var(--color-blue-400)"
        />
        <MetricCard
          label="Lowest Reported"
          value={lowestPrice > 0 ? formatBDT(lowestPrice) : '—'}
          sub={bestShopName ? `at ${bestShopName}` : 'No approved reports yet'}
          accent="#10b981"
        />
        <MetricCard
          label="Highest Reported"
          value={highestPrice > 0 ? formatBDT(highestPrice) : '—'}
          sub="Most expensive retailer"
          accent="#f59e0b"
        />
        <MetricCard
          label="30-Day Change"
          value={formatPct(change30d)}
          sub={isDrop ? 'Price declining' : isRise ? 'Price increasing' : 'Price stable'}
          accent={isDrop ? '#10b981' : isRise ? '#ef4444' : '#64748b'}
        />
      </div>

      {/* Specs + Actions Row */}
      <div className="grid lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader title="Specifications" subtitle={`${brand} ${model}`} />
          <CardBody>
            <div className="flex flex-wrap gap-2 mb-4">
              <Badge variant="info">{category}</Badge>
              <Badge variant="default">{brand}</Badge>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">{specs}</p>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Quick Actions" />
          <CardBody className="flex flex-col gap-3">
            <Button
              variant={addedToBuilder ? 'secondary' : 'primary'}
              size="md"
              leftIcon={<Cpu size={15} />}
              className="w-full"
              onClick={() => {
                setAddedToBuilder(true)
                navigate('/pc-builder')
              }}
            >
              Open in PC Builder
            </Button>
            <Button
              variant="secondary"
              size="md"
              leftIcon={<Bell size={15} />}
              className="w-full"
              onClick={handleQuickAlert}
            >
              Set Quick Alert (5% Below Lowest)
            </Button>

            {alertFeedback && (
              <p
                className={`text-xs ${
                  alertFeedback.type === 'success' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {alertFeedback.text}
              </p>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Historical Price Chart */}
      <Card>
        <CardHeader
          title="Price History"
          subtitle={
            isDemo
              ? 'Simulated monthly average prices in Bangladeshi Taka (BDT)'
              : 'Historical approved price averages in BDT'
          }
          action={
            <Badge variant="info" size="sm">
              <Calendar size={11} className="mr-1" />
              History
            </Badge>
          }
        />
        <CardBody>
          {priceHistory.length === 0 ? (
            <p className="text-xs text-slate-400 py-10 text-center">
              No historical approved price records available for this product yet.
            </p>
          ) : (
            <div className="w-full min-h-[280px]">
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={priceHistory} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="priceGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#3b82f6" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="month"
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    tickLine={{ stroke: '#334155' }}
                  />
                  <YAxis
                    stroke="#64748b"
                    tick={{ fill: '#94a3b8', fontSize: 12 }}
                    tickFormatter={v => formatBDT(v, true)}
                    tickLine={{ stroke: '#334155' }}
                    domain={['dataMin - 1000', 'dataMax + 1000']}
                  />
                  <Tooltip content={<PriceTooltip />} />
                  <Area
                    type="monotone"
                    dataKey="avg"
                    name="Average Price"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#priceGrad)"
                    activeDot={{ r: 6, fill: '#3b82f6', stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Shop-by-Shop Price Table */}
      <Card>
        <CardHeader
          title="Shop-by-Shop Price Comparison"
          subtitle={`${sortedShopPrices.length} retailer${sortedShopPrices.length === 1 ? '' : 's'} with approved pricing`}
          action={
            <Link to={`/price-comparison?product=${product.id}`}>
              <Button variant="ghost" size="sm" rightIcon={<ArrowRight size={13} />}>
                Full Comparison View
              </Button>
            </Link>
          }
        />
        <CardBody>
          {sortedShopPrices.length === 0 ? (
            <div className="py-10 text-center space-y-2">
              <p className="text-sm text-slate-300">No approved retailer quotes yet</p>
              <Link to={`/submit-price?product=${product.id}`}>
                <Button size="sm" variant="secondary">
                  Submit First Price Report
                </Button>
              </Link>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-700 text-xs font-semibold text-slate-400 uppercase tracking-wider">
                    <th className="px-4 py-3">Retailer</th>
                    <th className="px-4 py-3">Price (BDT)</th>
                    <th className="px-4 py-3">Diff vs Avg</th>
                    <th className="px-4 py-3">Stock</th>
                    <th className="px-4 py-3">Warranty</th>
                    <th className="px-4 py-3">Report Date</th>
                    <th className="px-4 py-3 text-right">Verified</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {sortedShopPrices.map((sp, idx) => {
                    const shopName = resolveShopName(sp.shopId)
                    const diff = sp.price - avgPrice
                    const isBest = idx === 0

                    return (
                      <tr
                        key={sp.shopId}
                        className={`transition-colors ${
                          isBest ? 'bg-emerald-500/5 hover:bg-emerald-500/10' : 'hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="px-4 py-3.5">
                          <span className="flex items-center gap-2 font-medium text-slate-200">
                            <Store size={14} className="text-blue-400" />
                            {shopName}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-mono font-bold text-slate-100">
                          {formatBDT(sp.price)}
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`text-xs font-semibold ${
                              diff < 0 ? 'text-emerald-400' : diff > 0 ? 'text-rose-400' : 'text-slate-400'
                            }`}
                          >
                            {diff < 0 ? formatBDT(diff) : diff > 0 ? `+${formatBDT(diff)}` : '—'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-300">{sp.stock}</td>
                        <td className="px-4 py-3.5 text-xs text-slate-400 font-mono">{sp.warranty}</td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                            <Clock size={12} className="text-slate-500" />
                            {sp.reportDate}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          {sp.verified === true ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                              <ShieldCheck size={12} /> Verified
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-500/15 text-amber-400 border border-amber-500/25">
                              <ShieldAlert size={12} /> Unverified
                            </span>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

function MetricCard({ label, value, sub, accent }) {
  return (
    <Card className="p-4">
      <p className="text-[11px] uppercase tracking-wider font-semibold text-slate-400 mb-1">{label}</p>
      <p className="text-xl font-bold font-mono" style={{ color: accent }}>
        {value}
      </p>
      {sub && <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>}
    </Card>
  )
}

function PriceTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md">
      <p className="text-xs font-semibold text-slate-200 mb-1">{label}</p>
      <p className="text-base font-bold font-mono text-blue-400">{formatBDT(payload[0].value)}</p>
      <p className="text-[11px] text-slate-400 mt-0.5">Average reported price</p>
    </div>
  )
}
