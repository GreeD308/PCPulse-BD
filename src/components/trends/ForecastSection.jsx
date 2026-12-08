import {
  ResponsiveContainer,
  ComposedChart,
  Line,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
} from 'recharts'
import { AlertCircle, Compass, Info, Sparkles } from 'lucide-react'
import Card, { CardHeader, CardBody } from '../ui/Card'
import Badge from '../ui/Badge'
import { formatBDT, formatPct } from '../../utils/format'
import { useTheme } from '../../context/themeContextDef'

export default function ForecastSection({ forecast, periodLabel }) {
  const { isDark } = useTheme()
  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.08)'
  const axisStroke = isDark ? '#64748b' : '#94a3b8'
  const tickFill = isDark ? '#94a3b8' : '#475569'
  const tickLineStroke = isDark ? '#334155' : '#cbd5e1'
  const legendColor = isDark ? '#cbd5e1' : '#334155'
  if (!forecast) return null

  return (
    <Card>
      <CardHeader
        title="Future Price Estimate"
        subtitle="Statistical baseline projection from sampled history — estimate only, not a price guarantee"
        action={
          <div className="flex items-center gap-2">
            <Badge variant="warning" size="sm">
              Estimate Only
            </Badge>
            {forecast.available && (
              <Badge variant="info" size="sm">
                {forecast.volatilityLevel} Uncertainty
              </Badge>
            )}
          </div>
        }
      />

      <CardBody className="space-y-5">
        {!forecast.available ? (
          <InsufficientForecastState forecast={forecast} periodLabel={periodLabel} />
        ) : (
          <>
            {/* Range summary & baseline explanation */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div
                className="rounded-lg border p-3.5"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                }}
              >
                <p className="text-[11px] uppercase tracking-wide text-slate-400">
                  Estimated Range ({forecast.estimatedRange.horizonLabel})
                </p>
                <p className="text-base font-bold font-mono text-amber-300 mt-1">
                  {formatBDT(forecast.estimatedRange.low)} – {formatBDT(forecast.estimatedRange.high)}
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Midpoint estimate:{' '}
                  <span className="font-mono font-semibold text-slate-200">
                    {formatBDT(forecast.estimatedRange.mid)}
                  </span>
                </p>
              </div>

              <div
                className="rounded-lg border p-3.5"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                }}
              >
                <p className="text-[11px] uppercase tracking-wide text-slate-400">
                  Baseline Trajectory
                </p>
                <p className="text-base font-bold font-mono text-slate-100 mt-1 capitalize flex items-center gap-1.5">
                  <Compass size={15} className="text-amber-400" />
                  {forecast.direction} ({formatPct(forecast.projectedChangePct)})
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Projected delta:{' '}
                  <span className="font-mono text-slate-200">
                    {forecast.projectedChangeBDT > 0 ? '+' : ''}
                    {formatBDT(forecast.projectedChangeBDT)}
                  </span>
                </p>
              </div>

              <div
                className="rounded-lg border p-3.5"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                }}
              >
                <p className="text-[11px] uppercase tracking-wide text-slate-400">
                  Model Transparency
                </p>
                <p className="text-xs text-slate-200 font-medium mt-1">
                  {forecast.actualPoints} historical observations used
                </p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  {forecast.methodSummary}
                </p>
              </div>
            </div>

            {/* Combined chart clearly distinguishing Historical vs. Forecast */}
            <div className="w-full h-[320px] pt-2">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={forecast.chartSeries}
                  margin={{ top: 14, right: 16, left: -4, bottom: 4 }}
                >
                  <CartesianGrid stroke={gridStroke} strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="label"
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 11 }}
                    tickLine={{ stroke: tickLineStroke }}
                    minTickGap={18}
                  />
                  <YAxis
                    stroke={axisStroke}
                    tick={{ fill: tickFill, fontSize: 11 }}
                    tickFormatter={val => formatBDT(val, true)}
                    tickLine={{ stroke: tickLineStroke }}
                    domain={[
                      dataMin => Math.max(0, Math.floor(dataMin * 0.96)),
                      dataMax => Math.ceil(dataMax * 1.04),
                    ]}
                  />
                  <Tooltip content={<ForecastTooltip />} />
                  <Legend
                    wrapperStyle={{ paddingTop: '12px', fontSize: '12px' }}
                    formatter={value => <span style={{ color: legendColor }}>{value}</span>}
                  />
                  <ReferenceLine
                    x={forecast.anchorLabel}
                    stroke="#475569"
                    strokeDasharray="3 3"
                    label={{
                      value: 'Forecast Start →',
                      position: 'insideTopLeft',
                      fill: '#fbbf24',
                      fontSize: 11,
                    }}
                  />
                  {/* Shaded estimated range */}
                  <Area
                    type="monotone"
                    dataKey="forecastRange"
                    name="Estimated Range (Band)"
                    stroke="none"
                    fill="#f59e0b"
                    fillOpacity={0.18}
                    connectNulls={false}
                  />
                  {/* Solid historical line */}
                  <Line
                    type="monotone"
                    dataKey="historicalPrice"
                    name="Historical (Approved)"
                    stroke="#3b82f6"
                    strokeWidth={2.5}
                    dot={{ r: 3, fill: '#3b82f6', strokeWidth: 0 }}
                    activeDot={{ r: 5.5, fill: '#60a5fa', stroke: '#fff', strokeWidth: 2 }}
                    connectNulls={false}
                  />
                  {/* Dashed forecast midpoint line */}
                  <Line
                    type="monotone"
                    dataKey="forecastMid"
                    name="Forecast Estimate (Baseline)"
                    stroke="#f59e0b"
                    strokeWidth={2.5}
                    strokeDasharray="6 4"
                    dot={{ r: 3.5, fill: '#f59e0b', strokeWidth: 0 }}
                    activeDot={{ r: 5.5, fill: '#fbbf24', stroke: '#fff', strokeWidth: 2 }}
                    connectNulls={false}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Explicit non-guarantee notice */}
            <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-amber-200/90">
              <Info size={15} className="text-amber-400 shrink-0 mt-0.5" />
              <span>
                <strong>Estimate Only — Not a Guarantee:</strong> Solid blue points show approved historical records from Supabase.
                Dashed amber points and the shaded band show a statistical linear baseline extrapolation with
                residual error (±{forecast.uncertaintyPct}%). Actual prices can diverge due to stock changes, promotions,
                or currency fluctuations.
              </span>
            </div>
          </>
        )}
      </CardBody>
    </Card>
  )
}

function InsufficientForecastState({ forecast, periodLabel }) {
  return (
    <div className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-6 flex flex-col sm:flex-row items-start gap-4">
      <div className="p-2.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-400 shrink-0">
        <AlertCircle size={22} />
      </div>
      <div className="space-y-2">
        <div className="flex items-center gap-2 flex-wrap">
          <h4 className="text-sm font-semibold text-amber-200">
            Insufficient Historical Data for Forecast
          </h4>
          <Badge variant="warning" size="sm">
            {forecast.actualPoints} / {forecast.requiredPoints} observations
          </Badge>
        </div>
        <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
          {forecast.reason} In the current <strong>{periodLabel}</strong> window, only{' '}
          <strong>{forecast.actualPoints}</strong> observation{forecast.actualPoints === 1 ? '' : 's'} exist.
          Rather than displaying arbitrary estimates, the forecast chart is withheld until enough samples are recorded.
        </p>
        <p className="text-[11px] text-slate-400 flex items-center gap-1.5">
          <Sparkles size={12} className="text-amber-400" />
          Try selecting a longer time period or another product with full 1-year history.
        </p>
      </div>
    </div>
  )
}

function ForecastTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null
  const row = payload[0]?.payload
  if (!row) return null

  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/95 p-3 shadow-xl backdrop-blur-md space-y-1.5">
      <div className="flex items-center justify-between gap-4 border-b border-slate-700/80 pb-1">
        <span className="text-xs font-semibold text-slate-200">{label}</span>
        <span
          className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded ${
            row.isForecast
              ? 'bg-amber-500/15 text-amber-300'
              : 'bg-blue-500/15 text-blue-300'
          }`}
        >
          {row.isForecast ? 'Forecast Estimate' : 'Historical'}
        </span>
      </div>

      {row.historicalPrice != null && (
        <div className="flex items-center justify-between gap-4 text-xs">
          <span className="text-slate-400">Sampled Price:</span>
          <span className="font-mono font-bold text-blue-300">
            {formatBDT(row.historicalPrice)}
          </span>
        </div>
      )}

      {row.isForecast && row.forecastMid != null && (
        <>
          <div className="flex items-center justify-between gap-4 text-xs">
            <span className="text-slate-400">Baseline Midpoint:</span>
            <span className="font-mono font-bold text-amber-300">
              {formatBDT(row.forecastMid)}
            </span>
          </div>
          {row.forecastLow != null && row.forecastHigh != null && (
            <div className="flex items-center justify-between gap-4 text-xs">
              <span className="text-slate-400">Estimated Band:</span>
              <span className="font-mono text-slate-200">
                {formatBDT(row.forecastLow)} – {formatBDT(row.forecastHigh)}
              </span>
            </div>
          )}
        </>
      )}
    </div>
  )
}
