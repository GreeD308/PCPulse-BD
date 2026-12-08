import { useState, useEffect } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import { AlertTriangle, CheckCircle2, TrendingDown, TrendingUp } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import { formatBDT, formatPct } from '../../utils/format'
import { getAdminMarketAnalysis } from '../../services/adminPanelService'
import { useTheme } from '../../context/themeContextDef'

export default function AdminMarketAnalysis() {
  const { isDark } = useTheme()
  const [products, setProducts] = useState([])
  const [insufficient, setInsufficient] = useState([])
  const [selectedId, setSelectedId] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  useEffect(() => {
    let active = true
    getAdminMarketAnalysis().then(res => {
      if (!active) return
      setProducts(res.products)
      setInsufficient(res.insufficientProducts)
      if (res.products[0]) setSelectedId(res.products[0].id)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const activeProduct = products.find(p => p.id === selectedId) ?? products[0] ?? null
  const chartData = activeProduct?.approvedObservations ?? []

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Market Analysis & Data Coverage"
        subtitle="Audit approved average/min/max prices, verified record counts, historical charts, and products with insufficient history"
      />

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}

      {/* Insufficient Historical Data Alert Panel */}
      <Card>
        <CardHeader
          title={`Products with Insufficient Historical Data (${insufficient.length})`}
          subtitle="Products below the minimum 5 approved observations required for baseline forecasts"
          action={
            <Badge variant={insufficient.length > 0 ? 'warning' : 'success'} size="sm">
              {insufficient.length > 0 ? `${insufficient.length} Flagged` : 'All Sufficient'}
            </Badge>
          }
        />
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400">Scanning history coverage…</p>
          ) : insufficient.length === 0 ? (
            <p className="text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 size={14} /> Every active product currently has ≥ 5 approved historical price observations.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {insufficient.map(p => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className="px-3 py-1.5 rounded-lg text-xs border border-amber-500/35 bg-amber-950/20 text-amber-200 cursor-pointer flex items-center gap-1.5"
                >
                  <AlertTriangle size={12} className="text-amber-400" />
                  {p.model} ({p.observationCount}/5 obs)
                </button>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {/* Selected Product Chart */}
      {activeProduct && (
        <Card>
          <CardHeader
            title={`Historical Chart: ${activeProduct.name}`}
            subtitle={`${activeProduct.observationCount} approved observations • ${activeProduct.verifiedRecordCount} verified • Status: ${activeProduct.marketStatus}`}
            action={
              <select
                value={activeProduct.id}
                onChange={e => setSelectedId(e.target.value)}
                className="px-3 py-1.5 rounded-lg text-xs border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              >
                {products.map(p => (
                  <option key={p.id} value={p.id}>
                    [{p.category}] {p.model}
                  </option>
                ))}
              </select>
            }
          />
          <CardBody>
            {chartData.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">
                No approved price records yet for this product.
              </p>
            ) : (
              <div className="w-full h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ top: 10, right: 16, left: -4, bottom: 4 }}>
                    <CartesianGrid
                      stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'}
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="label"
                      stroke={isDark ? '#64748b' : '#94a3b8'}
                      tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                      minTickGap={20}
                    />
                    <YAxis
                      stroke={isDark ? '#64748b' : '#94a3b8'}
                      tick={{ fill: isDark ? '#94a3b8' : '#475569', fontSize: 11 }}
                      tickFormatter={v => formatBDT(v, true)}
                      domain={['dataMin - 500', 'dataMax + 500']}
                    />
                    <Tooltip formatter={v => [formatBDT(v), 'Approved Price']} />
                    <Line type="monotone" dataKey="price" stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardBody>
        </Card>
      )}

      {/* Full Summary Table */}
      <Card>
        <CardHeader title="All Tracked Products — Market Summary" />
        <CardBody>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                  <th className="py-2.5 pr-3">Product</th>
                  <th className="py-2.5 pr-3">Avg</th>
                  <th className="py-2.5 pr-3">Min / Max</th>
                  <th className="py-2.5 pr-3">Movement</th>
                  <th className="py-2.5 pr-3">Verified Obs</th>
                  <th className="py-2.5 pr-3">Market Status</th>
                  <th className="py-2.5 text-right">Forecast</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {products.map(p => (
                  <tr
                    key={p.id}
                    onClick={() => setSelectedId(p.id)}
                    className="hover:bg-slate-800/30 cursor-pointer"
                  >
                    <td className="py-2.5 pr-3 font-medium text-slate-200">{p.model}</td>
                    <td className="py-2.5 pr-3 font-mono text-slate-200">
                      {p.avgPrice > 0 ? formatBDT(p.avgPrice) : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-400">
                      {p.historicalMin > 0 ? `${formatBDT(p.historicalMin)} – ${formatBDT(p.historicalMax)}` : '—'}
                    </td>
                    <td className="py-2.5 pr-3 font-mono">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          p.change30d < 0 ? 'text-emerald-400' : p.change30d > 0 ? 'text-rose-400' : 'text-slate-400'
                        }`}
                      >
                        {p.change30d < 0 ? <TrendingDown size={11} /> : p.change30d > 0 ? <TrendingUp size={11} /> : null}
                        {formatPct(p.change30d)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono text-slate-300">
                      {p.verifiedRecordCount} / {p.observationCount}
                    </td>
                    <td className="py-2.5 pr-3">
                      <Badge variant={p.marketStatusVariant} size="sm">
                        {p.marketStatus}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right font-mono">
                      {p.forecastAvailable && p.forecastRange ? (
                        <span className="text-amber-300">
                          {formatBDT(p.forecastRange.low, true)}–{formatBDT(p.forecastRange.high, true)}
                        </span>
                      ) : (
                        <span className="text-slate-500">Insufficient</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}
