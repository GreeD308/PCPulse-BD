import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts'
import { TrendingDown, TrendingUp, Minus, Calendar, BarChart3, Info } from 'lucide-react'
import Card, { CardHeader, CardBody } from '../ui/Card'
import Badge from '../ui/Badge'
import { formatBDT, formatPct } from '../../utils/format'
import { useTheme } from '../../context/themeContextDef'

export default function HistoricalPriceChart({ product, records, stats, periodLabel }) {
  const { isDark } = useTheme()
  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'
  const axisStroke = isDark ? '#64748b' : '#94a3b8'
  const tickFill = isDark ? '#94a3b8' : '#475569'
  const tickLineStroke = isDark ? '#334155' : '#cbd5e1'
  if (!records || records.length === 0 || !stats) {
    return (
      <Card>
        <CardHeader
          title="Historical Price Trend"
          subtitle={`${product?.name ?? 'Product'} • ${periodLabel}`}
        />
        <CardBody>
          <div className="flex flex-col items-center justify-center py-14 text-center gap-3">
            <div className="p-3 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-400">
              <BarChart3 size={28} />
            </div>
            <div className="max-w-md space-y-1">
              <p className="text-sm font-semibold text-slate-200">
                No historical observations in this timeframe
              </p>
              <p className="text-xs text-slate-400">
                No sampled price records were logged for {product?.model ?? 'this product'} during the selected{' '}
                {periodLabel.toLowerCase()} window. Try choosing a longer timeframe such as 6 Months or 1 Year.
              </p>
            </div>
          </div>
        </CardBody>
      </Card>
    )
  }

  const isDrop = stats.changeBDT < 0
  const isRise = stats.changeBDT > 0
  const changeColor = isDrop ? 'text-emerald-400' : isRise ? 'text-rose-400' : 'text-slate-300'

  return (
    <Card>
      <CardHeader
        title="Historical Price Line Chart"
        subtitle={`${product.name} • ${periodLabel} window (${stats.count} sampled observations)`}
        action={
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded bg-slate-800 text-slate-300 border border-slate-700">
              <Calendar size={12} className="text-blue-400" />
              Sampled BDT
            </span>
            <Badge variant={isDrop ? 'success' : isRise ? 'danger' : 'default'} size="sm">
              {stats.changeBDT > 0 ? '+' : ''}
              {formatBDT(stats.changeBDT)} ({formatPct(stats.changePct)})
            </Badge>
          </div>
        }
      />

      <CardBody className="space-y-5">
        {/* Summary stat tiles: Current, Min, Max, Average, Period Change */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <StatTile
            label="Latest Sampled"
            value={formatBDT(stats.current)}
            sub="Most recent record"
            valueClass="text-blue-300"
          />
          <StatTile
            label="Period Minimum"
            value={formatBDT(stats.min)}
            sub="Lowest in window"
            valueClass="text-emerald-400"
          />
          <StatTile
            label="Period Maximum"
            value={formatBDT(stats.max)}
            sub="Highest in window"
            valueClass="text-rose-400"
          />
          <StatTile
            label="Period Average"
            value={formatBDT(stats.average)}
            sub="Mean of samples"
            valueClass="text-slate-100"
          />
          <div
            className="col-span-2 sm:col-span-1 rounded-lg border px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--color-navy-900)',
              borderColor: 'var(--color-slate-700)',
            }}
          >
            <p className="text-[11px] uppercase tracking-wide text-slate-400">Period Change</p>
            <p className={`text-base font-bold font-mono mt-0.5 flex items-center gap-1 ${changeColor}`}>
              {isDrop && <TrendingDown size={15} />}
              {isRise && <TrendingUp size={15} />}
              {!isDrop && !isRise && <Minus size={15} />}
              {stats.changeBDT > 0 ? '+' : ''}
              {formatBDT(stats.changeBDT)}
            </p>
            <p className={`text-xs font-mono ${changeColor}`}>{formatPct(stats.changePct)} over {periodLabel.toLowerCase()}</p>
          </div>
        </div>

        {/* Line chart */}
        <div className="w-full h-[320px] pt-2">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={records} margin={{ top: 12, right: 16, left: -4, bottom: 4 }}>
              <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                stroke={axisStroke}
                tick={{ fill: tickFill, fontSize: 11 }}
                tickLine={{ stroke: tickLineStroke }}
                minTickGap={20}
              />
              <YAxis
                stroke={axisStroke}
                tick={{ fill: tickFill, fontSize: 11 }}
                tickFormatter={val => formatBDT(val, true)}
                tickLine={{ stroke: tickLineStroke }}
                domain={[
                  dataMin => Math.max(0, Math.floor(dataMin * 0.97)),
                  dataMax => Math.ceil(dataMax * 1.03),
                ]}
              />
              <Tooltip content={<HistoricalTooltip average={stats.average} />} />
              <ReferenceLine
                y={stats.average}
                stroke={tickFill}
                strokeDasharray="4 4"
                label={{
                  value: `Avg ${formatBDT(stats.average, true)}`,
                  position: 'insideTopRight',
                  fill: tickFill,
                  fontSize: 11,
                }}
              />
              <Line
                type="monotone"
                dataKey="price"
                name="Approved Price"
                stroke="#3b82f6"
                strokeWidth={2.5}
                dot={{ r: 3.5, fill: '#3b82f6', strokeWidth: 0 }}
                activeDot={{ r: 6, fill: '#60a5fa', stroke: '#ffffff', strokeWidth: 2 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* Footer context */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 pt-3 border-t border-slate-700/50">
          <span className="flex items-center gap-1.5">
            <Info size={13} className="text-slate-500 shrink-0" />
            Historical observations reflect approved price records saved in Supabase.
          </span>
          <span className="font-mono text-[11px] text-slate-400">
            Span: {records[0].date} → {records[records.length - 1].date}
          </span>
        </div>
      </CardBody>
    </Card>
  )
}

function StatTile({ label, value, sub, valueClass }) {
  return (
    <div
      className="rounded-lg border px-3.5 py-2.5"
      style={{
        backgroundColor: 'var(--color-navy-900)',
        borderColor: 'var(--color-slate-700)',
      }}
    >
      <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
      <p className={`text-base font-bold font-mono mt-0.5 ${valueClass}`}>{value}</p>
      <p className="text-[11px] text-slate-500 mt-0.5">{sub}</p>
    </div>
  )
}

function HistoricalTooltip({ active, payload, label, average }) {
  if (!active || !payload || !payload.length) return null
  const point = payload[0]?.payload
  const price = payload[0]?.value
  const diffFromAvg = price - average

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md">
      <p className="text-xs font-semibold text-slate-200 mb-1">
        {label} {point?.date ? `(${point.date})` : ''}
      </p>
      <p className="text-[11px] uppercase tracking-wider text-blue-400 mb-1">Historical Sample</p>
      <p className="text-base font-bold font-mono text-slate-100">{formatBDT(price)}</p>
      <p className="text-[11px] text-slate-400 mt-1 font-mono">
        {diffFromAvg === 0
          ? 'At period average'
          : `${diffFromAvg > 0 ? '+' : '-'}${formatBDT(Math.abs(diffFromAvg))} vs. period avg`}
      </p>
    </div>
  )
}
