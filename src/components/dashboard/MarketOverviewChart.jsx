import { useState } from 'react'
import {
  ResponsiveContainer,
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts'
import { TrendingDown, TrendingUp, Calendar, Info, LineChart as LineChartIcon } from 'lucide-react'
import Card, { CardHeader, CardBody } from '../ui/Card'
import Badge from '../ui/Badge'
import { formatBDT } from '../../utils/format'
import { useTheme } from '../../context/themeContextDef'

export default function MarketOverviewChart({
  trends = [],
  chartCategories = [],
  loading = false,
}) {
  const [activeCategory, setActiveCategory] = useState('ALL')
  const { isDark } = useTheme()

  const categoryOptions = [
    { key: 'ALL', label: 'All Categories' },
    { key: 'GPU', label: 'GPU' },
    { key: 'CPU', label: 'CPU' },
    { key: 'Motherboard', label: 'Motherboard' },
    { key: 'SSD', label: 'SSD' },
    { key: 'RAM', label: 'RAM' },
  ]

  const isSingle = activeCategory !== 'ALL'
  const selectedConfig = chartCategories.find(c => c.key === activeCategory)

  const singlePoints = isSingle
    ? trends.filter(row => typeof row[activeCategory] === 'number' && row[activeCategory] > 0)
    : trends

  let statsDisplay = null
  if (isSingle && singlePoints.length >= 1) {
    const startVal = singlePoints[0][activeCategory]
    const endVal = singlePoints[singlePoints.length - 1][activeCategory]
    const diff = endVal - startVal
    const pct = startVal > 0 ? ((diff / startVal) * 100).toFixed(1) : '0.0'
    statsDisplay = {
      startVal,
      endVal,
      diff,
      pct,
      color: selectedConfig?.color || '#3b82f6',
    }
  }

  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'
  const axisStroke = isDark ? '#64748b' : '#94a3b8'
  const tickFill = isDark ? '#94a3b8' : '#475569'
  const tickLineStroke = isDark ? '#334155' : '#cbd5e1'
  const legendTextColor = isDark ? '#cbd5e1' : '#334155'

  return (
    <Card className="w-full">
      <CardHeader
        title="Historical Category Price Index"
        subtitle="Monthly average BDT derived strictly from approved Supabase price reports"
        action={
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="hidden sm:inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700">
              <Calendar size={12} className="text-blue-400" />
              {trends.length} Month{trends.length === 1 ? '' : 's'}
            </span>
            <Badge variant="success" size="sm">
              Supabase Approved Data
            </Badge>
          </div>
        }
      />

      <CardBody>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-700/60">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
            {categoryOptions.map(opt => {
              const isActive = activeCategory === opt.key
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setActiveCategory(opt.key)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all duration-150 whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-blue-600 text-white shadow-sm shadow-blue-500/20'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white border border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {isSingle && statsDisplay ? (
              <div className="flex items-center gap-2">
                <span className="text-slate-400">Latest Avg:</span>
                <span className="font-semibold text-slate-100 font-mono">
                  {formatBDT(statsDisplay.endVal)}
                </span>
                {singlePoints.length >= 2 && (
                  <span
                    className={`font-semibold flex items-center gap-0.5 ${
                      statsDisplay.diff <= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {statsDisplay.diff <= 0 ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
                    {statsDisplay.pct}% ({formatBDT(Math.abs(statsDisplay.diff))})
                  </span>
                )}
              </div>
            ) : (
              <span className="text-slate-400">
                Aggregated from approved historical reports in Supabase
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="h-[320px] flex items-center justify-center text-xs text-slate-400">
            Loading approved historical market index…
          </div>
        ) : (isSingle ? singlePoints.length === 0 : trends.length === 0) ? (
          <div className="h-[260px] flex flex-col items-center justify-center text-center gap-2 border border-dashed border-slate-700 rounded-xl p-6">
            <LineChartIcon size={24} className="text-slate-500" />
            <p className="text-sm font-medium text-slate-200">
              No historical price index records available yet
            </p>
            <p className="text-xs text-slate-400 max-w-md">
              Add or approve price reports in the Admin Panel to populate historical category trends.
            </p>
          </div>
        ) : (
          <div className="w-full min-h-[330px] sm:min-h-[360px] pt-2">
            <ResponsiveContainer width="100%" height={340}>
              {isSingle ? (
                <AreaChart data={singlePoints} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <defs>
                    <linearGradient id="categoryGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={statsDisplay?.color || '#3b82f6'} stopOpacity={0.4} />
                      <stop offset="95%" stopColor={statsDisplay?.color || '#3b82f6'} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="month"
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 12 }}
                    tickLine={{ stroke: tickLineStroke }}
                  />
                  <YAxis
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 12 }}
                    tickFormatter={val => formatBDT(val, true)}
                    tickLine={{ stroke: tickLineStroke }}
                    domain={['auto', 'auto']}
                  />
                  <Tooltip content={<CustomSingleTooltip categoryName={activeCategory} color={statsDisplay?.color} />} />
                  <Area
                    type="monotone"
                    dataKey={activeCategory}
                    name={`${activeCategory} Average`}
                    stroke={statsDisplay?.color || '#3b82f6'}
                    strokeWidth={2.5}
                    fillOpacity={1}
                    fill="url(#categoryGradient)"
                    connectNulls
                    activeDot={{ r: 6, fill: statsDisplay?.color, stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              ) : (
                <LineChart data={trends} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="month"
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 12 }}
                    tickLine={{ stroke: tickLineStroke }}
                  />
                  <YAxis
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 12 }}
                    tickFormatter={val => formatBDT(val, true)}
                    tickLine={{ stroke: tickLineStroke }}
                  />
                  <Tooltip content={<CustomMultiTooltip />} />
                  <Legend
                    wrapperStyle={{ paddingTop: '16px', fontSize: '12px' }}
                    formatter={value => <span style={{ color: legendTextColor }}>{value}</span>}
                  />
                  {chartCategories.map(cat => (
                    <Line
                      key={cat.key}
                      type="monotone"
                      dataKey={cat.key}
                      name={cat.name}
                      stroke={cat.color}
                      strokeWidth={cat.strokeWidth}
                      connectNulls
                      dot={{ r: 3, fill: cat.color }}
                      activeDot={{ r: 6, stroke: '#ffffff', strokeWidth: 2 }}
                    />
                  ))}
                </LineChart>
              )}
            </ResponsiveContainer>
          </div>
        )}

        <div className="flex items-center justify-between text-xs text-slate-400 pt-3 mt-3 border-t border-slate-700/50">
          <div className="flex items-center gap-1.5">
            <Info size={13} className="text-slate-500" />
            <span>Averages reflect only approved reports stored in Supabase price_reports.</span>
          </div>
          <span className="hidden sm:inline font-mono text-[11px] text-slate-500">
            Currency: BDT (৳)
          </span>
        </div>
      </CardBody>
    </Card>
  )
}

function CustomMultiTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md">
      <p className="text-xs font-semibold text-slate-200 mb-2 border-b border-slate-700/80 pb-1">
        {label} (Approved Avg BDT)
      </p>
      <div className="space-y-1.5">
        {payload.map((entry, index) => (
          <div key={`tooltip-${index}`} className="flex items-center justify-between gap-4 text-xs">
            <span className="flex items-center gap-1.5" style={{ color: entry.color }}>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: entry.color }} />
              <span className="text-slate-300">{entry.name}:</span>
            </span>
            <span className="font-mono font-semibold text-slate-100">{formatBDT(entry.value)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function CustomSingleTooltip({ active, payload, label, categoryName, color }) {
  if (!active || !payload || !payload.length) return null
  const data = payload[0]

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md">
      <p className="text-xs font-semibold text-slate-200 mb-1">
        {label} • {categoryName} Avg
      </p>
      <div className="flex items-baseline gap-2 mt-1">
        <span className="text-lg font-bold font-mono" style={{ color: color || '#3b82f6' }}>
          {formatBDT(data.value)}
        </span>
        <span className="text-[11px] text-slate-400">approved avg</span>
      </div>
    </div>
  )
}
