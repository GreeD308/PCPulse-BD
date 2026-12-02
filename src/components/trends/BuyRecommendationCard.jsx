import { CheckCircle2, Clock, ShieldCheck, AlertTriangle, HelpCircle } from 'lucide-react'
import Card, { CardHeader, CardBody } from '../ui/Card'
import Badge from '../ui/Badge'
import { formatBDT } from '../../utils/format'

export default function BuyRecommendationCard({ stats, marketStatus, recommendation, explanation }) {
  if (!stats || !marketStatus || !recommendation) return null

  const toneConfig = {
    success: {
      border: 'border-emerald-500/30',
      bg: 'bg-emerald-950/20',
      text: 'text-emerald-300',
      icon: CheckCircle2,
    },
    warning: {
      border: 'border-amber-500/30',
      bg: 'bg-amber-950/20',
      text: 'text-amber-300',
      icon: Clock,
    },
    info: {
      border: 'border-blue-500/30',
      bg: 'bg-blue-950/20',
      text: 'text-blue-300',
      icon: HelpCircle,
    },
  }

  const tone = toneConfig[recommendation.tone] ?? toneConfig.info
  const VerdictIcon = tone.icon

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* ── Market Status & Trend Explanation ── */}
      <Card>
        <CardHeader
          title="Market Status & Trend Analysis"
          subtitle="Classification based on latest price relative to selected period"
          action={
            <Badge variant={marketStatus.variant} size="md">
              {marketStatus.status}
            </Badge>
          }
        />
        <CardBody className="space-y-4">
          <div
            className="rounded-lg border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--color-navy-900)',
              borderColor: 'var(--color-slate-700)',
            }}
          >
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-400">Position in Period Range</span>
              <span className="font-mono text-slate-200 font-semibold">
                {stats.rangePositionPct}% (Min → Max)
              </span>
            </div>
            {/* Visual range bar */}
            <div className="relative h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.max(4, Math.min(100, stats.rangePositionPct))}%`,
                  backgroundColor:
                    marketStatus.variant === 'success'
                      ? '#10b981'
                      : marketStatus.variant === 'danger'
                      ? '#ef4444'
                      : '#3b82f6',
                }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
              <span>Low: {formatBDT(stats.min)}</span>
              <span>Avg: {formatBDT(stats.average)}</span>
              <span>High: {formatBDT(stats.max)}</span>
            </div>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed">
            <strong className="text-slate-100">Status Basis:</strong> {marketStatus.rationale}
          </p>

          {explanation && (
            <div className="space-y-2.5 pt-2 border-t border-slate-700/60">
              <div>
                <p className="text-xs font-semibold text-slate-200 mb-1">Trend Summary</p>
                <p className="text-xs text-slate-300 leading-relaxed">{explanation.trendSummary}</p>
              </div>
              <div>
                <p className="text-xs font-semibold text-slate-200 mb-1">Uncertainty & Limitations</p>
                <p className="text-xs text-slate-400 leading-relaxed">{explanation.uncertaintyNote}</p>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* ── "Should I Buy Now?" Explicit Rules Card ── */}
      <Card>
        <CardHeader
          title="Should I Buy Now?"
          subtitle="Transparent rule-based guidance derived from period statistics"
        />
        <CardBody className="space-y-4">
          <div className={`rounded-xl border ${tone.border} ${tone.bg} p-4 flex items-start gap-3`}>
            <VerdictIcon size={20} className={`${tone.text} shrink-0 mt-0.5`} />
            <div>
              <p className={`text-sm font-bold ${tone.text}`}>{recommendation.verdict}</p>
              <p className="text-xs text-slate-300 mt-1 leading-relaxed">{recommendation.summary}</p>
            </div>
          </div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5">
              Explicit Decision Rules Checked
            </p>
            <div className="space-y-2">
              {recommendation.rulesEvaluated.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2.5 rounded-lg border px-3 py-2.5"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                  }}
                >
                  {item.passed ? (
                    <ShieldCheck size={15} className="text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle size={15} className="text-amber-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-semibold text-slate-200">{item.rule}</span>
                      <span
                        className={`text-[10px] font-medium px-1.5 py-0.5 rounded ${
                          item.passed
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-amber-500/15 text-amber-300'
                        }`}
                      >
                        {item.passed ? 'Favorable' : 'Caution'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  )
}
