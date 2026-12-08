import { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import {
  Bot,
  Play,
  Square,
  Save,
  Timer,
  Activity,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Info,
  Trash2,
  Tag,
  Cpu,
  Globe,
  ShieldCheck,
  ListChecks,
} from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Button from '../../components/ui/Button'
import Badge from '../../components/ui/Badge'
import { useAuth } from '../../context/authContextDef'
import { useCatalogData } from '../../hooks'
import { formatBDT } from '../../utils/format'
import { getAiCollectorConfig, saveAiCollectorConfig } from '../../services/adminPanelService'
import {
  DEFAULT_AI_COLLECTOR_CONFIG,
  INTERVAL_OPTIONS,
  PROVIDER_OPTIONS,
  buildScanTargets,
  simulateExtraction,
  summariseRun,
} from '../../utils/aiCollectorDemo'

const LOG_KEY = 'pcpulse_ai_collector_logs'
const RUNS_KEY = 'pcpulse_ai_collector_runs'
const MAX_LOGS = 200
const MAX_RUNS = 20
const STEP_DELAY_MS = 70

function loadLocal(key) {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveLocal(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // ignore quota errors
  }
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

function timeLabel(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function formatCountdown(ms) {
  if (ms <= 0) return 'due now'
  const s = Math.floor(ms / 1000)
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  if (h > 0) return `${h}h ${m}m`
  if (m > 0) return `${m}m ${sec}s`
  return `${sec}s`
}

const LEVEL_STYLE = {
  info: 'text-blue-300',
  success: 'text-emerald-300',
  warn: 'text-amber-300',
  error: 'text-rose-300',
}

function StatTile({ label, value, sub, icon: Icon, color }) {
  return (
    <Card>
      <CardBody className="py-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-wider text-slate-400">{label}</p>
            <p className="text-lg font-semibold text-slate-100 mt-0.5 truncate">{value}</p>
            {sub && <p className="text-[11px] text-slate-400 mt-0.5 truncate">{sub}</p>}
          </div>
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{ backgroundColor: `${color}22`, color }}
          >
            <Icon size={17} />
          </div>
        </div>
      </CardBody>
    </Card>
  )
}

const selectClass = 'w-full px-3 py-2 rounded-lg text-xs border outline-none'
const selectStyle = {
  backgroundColor: 'var(--color-navy-900)',
  borderColor: 'var(--color-slate-700)',
  color: 'var(--color-slate-200)',
}

export default function AdminAiCollector() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }
  const { products, shops, categories, loading: catalogLoading, error: catalogError } = useCatalogData()

  const [config, setConfig] = useState(DEFAULT_AI_COLLECTOR_CONFIG)
  const [savedConfig, setSavedConfig] = useState(DEFAULT_AI_COLLECTOR_CONFIG)
  const [configLoading, setConfigLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  const [scope, setScope] = useState('ALL')
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0, current: '' })
  const [results, setResults] = useState([])
  const [decisions, setDecisions] = useState({})
  const [logs, setLogs] = useState(() => loadLocal(LOG_KEY))
  const [runs, setRuns] = useState(() => loadLocal(RUNS_KEY))
  const [logFilter, setLogFilter] = useState('all')
  const [now, setNow] = useState(() => Date.now())

  const abortRef = useRef(false)
  const runningRef = useRef(false)

  // ── Load saved configuration from Supabase ────────────────────────────────
  useEffect(() => {
    let active = true
    getAiCollectorConfig(DEFAULT_AI_COLLECTOR_CONFIG).then(res => {
      if (!active) return
      setConfig(res.data)
      setSavedConfig(res.data)
      if (res.error) setNotice({ type: 'error', text: res.error })
      setConfigLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const addLog = useCallback((level, message) => {
    setLogs(prev => {
      const next = [{ id: `${Date.now()}-${Math.random()}`, at: new Date().toISOString(), level, message }, ...prev].slice(
        0,
        MAX_LOGS
      )
      saveLocal(LOG_KEY, next)
      return next
    })
  }, [])

  const lastRun = runs[0] ?? null

  // ── Run the (simulated) collection pipeline ───────────────────────────────
  const runCollector = useCallback(
    async trigger => {
      if (runningRef.current) return
      const targets = buildScanTargets(products, shops, {
        category: scope,
        disabledShopIds: savedConfig.disabledShopIds ?? [],
        maxPages: Number(savedConfig.maxPagesPerRun) || 60,
      })
      if (targets.length === 0) {
        addLog('warn', 'Run skipped: no product pages match the current scope and enabled shops.')
        return
      }

      runningRef.current = true
      abortRef.current = false
      setRunning(true)
      setResults([])
      setDecisions({})
      const startedAt = new Date().toISOString()
      const startMs = Date.now()
      addLog(
        'info',
        `${trigger === 'auto' ? 'Automatic' : 'Manual'} run started — ${targets.length} pages queued (${
          scope === 'ALL' ? 'all categories' : scope
        }, model ${savedConfig.model}, SIMULATED).`
      )

      const collected = []
      for (let i = 0; i < targets.length; i++) {
        if (abortRef.current) {
          addLog('warn', `Run stopped by admin after ${i} of ${targets.length} pages.`)
          break
        }
        const t = targets[i]
        setProgress({ done: i, total: targets.length, current: `${t.productName} @ ${t.shopName}` })
        await sleep(STEP_DELAY_MS)
        const r = simulateExtraction(t, Math.random, Number(savedConfig.dealThresholdPct) || 4)
        collected.push(r)
        if (r.status === 'error') {
          addLog('error', `${t.shopName} · ${t.productName}: ${r.error}`)
        } else if (r.status === 'changed') {
          addLog(
            r.possibleDeal ? 'success' : 'info',
            `${t.shopName} · ${t.productName}: ${formatBDT(t.currentPrice)} → ${formatBDT(r.extractedPrice)} (${
              r.changePct > 0 ? '+' : ''
            }${r.changePct}%, confidence ${Math.round(r.confidence * 100)}%)${r.possibleDeal ? ' — possible deal' : ''}`
          )
        }
        setResults([...collected])
      }

      const summary = summariseRun(collected)
      const run = {
        id: `run-${startMs}`,
        trigger,
        startedAt,
        finishedAt: new Date().toISOString(),
        durationMs: Date.now() - startMs,
        scope,
        stopped: abortRef.current,
        ...summary,
      }
      setRuns(prev => {
        const next = [run, ...prev].slice(0, MAX_RUNS)
        saveLocal(RUNS_KEY, next)
        return next
      })
      setProgress({ done: collected.length, total: targets.length, current: '' })
      addLog(
        summary.errors > 0 ? 'warn' : 'success',
        `Run finished: ${summary.scanned} scanned, ${summary.changed} price changes, ${summary.unchanged} unchanged, ${summary.errors} errors, ${summary.deals} possible deals. Changes queued for admin review.`
      )
      runningRef.current = false
      setRunning(false)
    },
    [products, shops, scope, savedConfig, addLog]
  )

  // ── Automatic mode scheduler (runs while this page is open in demo mode) ──
  const nextRunAt = useMemo(() => {
    if (!savedConfig.enabled) return null
    const intervalMs = (Number(savedConfig.intervalMinutes) || 360) * 60 * 1000
    const base = lastRun ? new Date(lastRun.startedAt).getTime() : null
    return base ? base + intervalMs : null
  }, [savedConfig, lastRun])

  // Keep the latest values in a ref so the 1-second timer always sees fresh state
  const schedulerRef = useRef({ nextRunAt, catalogLoading, runCollector })
  useEffect(() => {
    schedulerRef.current = { nextRunAt, catalogLoading, runCollector }
  }, [nextRunAt, catalogLoading, runCollector])

  useEffect(() => {
    if (!savedConfig.enabled) return undefined
    const id = setInterval(() => {
      const t = Date.now()
      setNow(t)
      const s = schedulerRef.current
      if (s.catalogLoading || runningRef.current) return
      if (s.nextRunAt === null || t >= s.nextRunAt) {
        s.runCollector('auto')
      }
    }, 1000)
    return () => clearInterval(id)
  }, [savedConfig.enabled])

  // ── Config save ───────────────────────────────────────────────────────────
  const dirty = JSON.stringify(config) !== JSON.stringify(savedConfig)

  const handleSave = async () => {
    setSaving(true)
    setNotice(null)
    const res = await saveAiCollectorConfig(config, actor)
    setSaving(false)
    if (res.error) {
      setNotice({ type: 'error', text: res.error })
      return
    }
    setSavedConfig(config)
    setNotice({ type: 'success', text: 'AI collector settings saved to Supabase.' })
    addLog(
      'info',
      `Settings saved: automatic mode ${config.enabled ? 'ON' : 'OFF'}, ${
        INTERVAL_OPTIONS.find(o => o.value === Number(config.intervalMinutes))?.label ?? `${config.intervalMinutes} min`
      }, provider ${config.provider}/${config.model}.`
    )
  }

  const toggleShop = shopId => {
    setConfig(c => {
      const disabled = new Set(c.disabledShopIds ?? [])
      if (disabled.has(shopId)) disabled.delete(shopId)
      else disabled.add(shopId)
      return { ...c, disabledShopIds: [...disabled] }
    })
  }

  // ── Review queue ──────────────────────────────────────────────────────────
  const reviewQueue = results.filter(r => r.status === 'changed')
  const pendingCount = reviewQueue.filter(r => !decisions[r.key]).length

  const decide = (row, decision) => {
    setDecisions(d => ({ ...d, [row.key]: decision }))
    addLog(
      decision === 'approved' ? 'success' : 'warn',
      `Admin ${decision} ${row.productName} @ ${row.shopName}: ${formatBDT(row.extractedPrice)} (demo — recorded locally, no database write).`
    )
  }

  const decideAll = decision => {
    const pending = reviewQueue.filter(r => !decisions[r.key])
    if (pending.length === 0) return
    setDecisions(d => {
      const next = { ...d }
      for (const r of pending) next[r.key] = decision
      return next
    })
    addLog('info', `Admin ${decision} ${pending.length} queued price changes (demo — no database write).`)
  }

  const clearLogs = () => {
    setLogs([])
    setRuns([])
    saveLocal(LOG_KEY, [])
    saveLocal(RUNS_KEY, [])
  }

  const visibleLogs = logFilter === 'all' ? logs : logs.filter(l => l.level === logFilter)
  const categoryNames = categories.length ? categories.map(c => c.name) : [...new Set(products.map(p => p.category))]
  const enabledShopCount = shops.filter(s => !(savedConfig.disabledShopIds ?? []).includes(s.id)).length
  const providerInfo = PROVIDER_OPTIONS.find(p => p.value === config.provider) ?? PROVIDER_OPTIONS[0]
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 0

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="AI Price Collector"
        subtitle="Automatically collect shop prices with an AI extraction model, review changes, and keep price history, trends and deals up to date"
      />

      {/* Demo disclosure */}
      <div className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-4 py-3 text-xs text-amber-200 flex gap-2.5">
        <Info size={15} className="shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold">Demo mode — no AI provider is connected yet.</p>
          <p className="text-amber-200/90">
            Runs <b>simulate</b> what the AI extraction step would return, starting from each product&apos;s latest approved
            price. Simulated results are <b>never written to the database</b>, so real price history, trends and deals are
            not affected. Settings below are saved to Supabase; run history and logs are kept in this browser.
          </p>
        </div>
      </div>

      {notice && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-xs flex items-center gap-2 ${
            notice.type === 'error'
              ? 'border-rose-500/35 bg-rose-950/25 text-rose-300'
              : 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300'
          }`}
        >
          {notice.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />} {notice.text}
        </div>
      )}
      {catalogError && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-2.5 text-xs text-rose-300">
          {catalogError}
        </div>
      )}

      {/* Status tiles */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <StatTile
          label="AI Provider"
          value="Demo (simulated)"
          sub={`${providerInfo.label} · ${savedConfig.model}`}
          icon={Cpu}
          color="#f59e0b"
        />
        <StatTile
          label="Automatic Mode"
          value={savedConfig.enabled ? 'ON' : 'OFF'}
          sub={
            savedConfig.enabled
              ? `Next run: ${nextRunAt ? formatCountdown(nextRunAt - now) : 'starting…'}`
              : 'Manual runs only'
          }
          icon={Timer}
          color={savedConfig.enabled ? '#10b981' : '#64748b'}
        />
        <StatTile
          label="Last Run"
          value={lastRun ? `${lastRun.scanned} pages` : 'Never'}
          sub={lastRun ? `${timeLabel(lastRun.startedAt)} · ${lastRun.successRate}% success` : 'Start a manual run below'}
          icon={Activity}
          color="#3b82f6"
        />
        <StatTile
          label="Awaiting Review"
          value={String(pendingCount)}
          sub={`${enabledShopCount} shops · ${products.length} products tracked`}
          icon={ListChecks}
          color="#8b5cf6"
        />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Manual control */}
        <Card className="xl:col-span-2">
          <CardHeader
            title="Manual Control"
            subtitle="Start a collection run now for all products or a single category"
          />
          <CardBody className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="sm:w-60">
                <label className="block text-[11px] text-slate-400 mb-1">Scope</label>
                <select
                  value={scope}
                  onChange={e => setScope(e.target.value)}
                  disabled={running}
                  className={selectClass}
                  style={selectStyle}
                >
                  <option value="ALL">All categories</option>
                  {categoryNames.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex gap-2">
                <Button
                  leftIcon={<Play size={14} />}
                  onClick={() => runCollector('manual')}
                  disabled={running || catalogLoading || products.length === 0}
                >
                  {running ? 'Running…' : 'Run Now'}
                </Button>
                <Button
                  variant="danger"
                  leftIcon={<Square size={13} />}
                  onClick={() => {
                    abortRef.current = true
                  }}
                  disabled={!running}
                >
                  Stop
                </Button>
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] text-slate-400 mb-1">
                <span className="truncate pr-2">
                  {running ? `Extracting: ${progress.current}` : progress.total ? 'Last run complete' : 'Idle'}
                </span>
                <span className="font-mono">
                  {progress.done}/{progress.total || 0}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all"
                  style={{ width: `${pct}%`, backgroundColor: 'var(--color-accent, #3b82f6)' }}
                />
              </div>
            </div>

            {results.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                {Object.entries(summariseRun(results)).map(([k, v]) => (
                  <div key={k} className="rounded-lg border border-slate-700 px-2 py-2">
                    <p className="text-base font-semibold text-slate-100">
                      {v}
                      {k === 'successRate' ? '%' : ''}
                    </p>
                    <p className="text-[10px] uppercase tracking-wider text-slate-400">
                      {
                        {
                          scanned: 'Scanned',
                          changed: 'Changed',
                          unchanged: 'Unchanged',
                          errors: 'Errors',
                          deals: 'Possible deals',
                          successRate: 'Success',
                        }[k]
                      }
                    </p>
                  </div>
                )).slice(0, 5)}
              </div>
            )}
          </CardBody>
        </Card>

        {/* Automatic control */}
        <Card>
          <CardHeader
            title="Automatic Control"
            subtitle="Schedule and model settings (saved to Supabase)"
            action={
              <Badge variant={savedConfig.enabled ? 'success' : 'default'} size="sm">
                {savedConfig.enabled ? 'Active' : 'Paused'}
              </Badge>
            }
          />
          <CardBody className="space-y-3">
            {configLoading ? (
              <p className="text-xs text-slate-400">Loading settings…</p>
            ) : (
              <>
                <label className="flex items-center justify-between gap-3 text-xs text-slate-200">
                  <span>Automatic collection</span>
                  <input
                    type="checkbox"
                    checked={Boolean(config.enabled)}
                    onChange={e => setConfig(c => ({ ...c, enabled: e.target.checked }))}
                    className="w-4 h-4 accent-blue-500"
                  />
                </label>
                <div>
                  <label className="block text-[11px] text-slate-400 mb-1">Run interval</label>
                  <select
                    value={config.intervalMinutes}
                    onChange={e => setConfig(c => ({ ...c, intervalMinutes: Number(e.target.value) }))}
                    className={selectClass}
                    style={selectStyle}
                  >
                    {INTERVAL_OPTIONS.map(o => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Provider</label>
                    <select
                      value={config.provider}
                      onChange={e => {
                        const prov = PROVIDER_OPTIONS.find(p => p.value === e.target.value) ?? PROVIDER_OPTIONS[0]
                        setConfig(c => ({ ...c, provider: prov.value, model: prov.models[0] }))
                      }}
                      className={selectClass}
                      style={selectStyle}
                    >
                      {PROVIDER_OPTIONS.map(p => (
                        <option key={p.value} value={p.value}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Model</label>
                    <select
                      value={config.model}
                      onChange={e => setConfig(c => ({ ...c, model: e.target.value }))}
                      className={selectClass}
                      style={selectStyle}
                    >
                      {providerInfo.models.map(m => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Max pages / run</label>
                    <input
                      type="number"
                      min="1"
                      max="500"
                      value={config.maxPagesPerRun}
                      onChange={e => setConfig(c => ({ ...c, maxPagesPerRun: Number(e.target.value) }))}
                      className={selectClass}
                      style={selectStyle}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-400 mb-1">Deal flag drop (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="50"
                      step="0.5"
                      value={config.dealThresholdPct}
                      onChange={e => setConfig(c => ({ ...c, dealThresholdPct: Number(e.target.value) }))}
                      className={selectClass}
                      style={selectStyle}
                    />
                  </div>
                </div>
                <label className="flex items-start gap-2 text-[11px] text-slate-300">
                  <input type="checkbox" checked readOnly className="mt-0.5 accent-blue-500" />
                  <span>
                    Require admin approval before any AI price is published{' '}
                    <span className="text-slate-500">(always on)</span>
                  </span>
                </label>
                <Button
                  leftIcon={<Save size={13} />}
                  onClick={handleSave}
                  disabled={saving || !dirty}
                  className="w-full justify-center"
                >
                  {saving ? 'Saving…' : dirty ? 'Save Settings' : 'Saved'}
                </Button>
                <p className="text-[10.5px] text-slate-500 leading-relaxed">
                  Demo: automatic runs happen while this page is open. In production a server job (Supabase Edge Function
                  + cron) runs them, and the AI key stays on the server.
                </p>
              </>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Review queue */}
      <Card>
        <CardHeader
          title="Review Queue"
          subtitle="Price changes detected in the latest run — nothing is published without approval"
          action={
            reviewQueue.length > 0 && (
              <div className="flex gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => decideAll('approved')} disabled={pendingCount === 0}>
                  Approve all
                </Button>
                <Button size="sm" variant="ghost" onClick={() => decideAll('rejected')} disabled={pendingCount === 0}>
                  Reject all
                </Button>
              </div>
            )
          }
        />
        <CardBody>
          {reviewQueue.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              {running ? 'Waiting for results…' : 'No changes to review. Start a run to populate the queue.'}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                    <th className="py-2 pr-3">Product</th>
                    <th className="py-2 pr-3">Shop</th>
                    <th className="py-2 pr-3">Current</th>
                    <th className="py-2 pr-3">AI Extracted</th>
                    <th className="py-2 pr-3">Change</th>
                    <th className="py-2 pr-3">Confidence</th>
                    <th className="py-2 text-right">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {reviewQueue.map(r => {
                    const decision = decisions[r.key]
                    return (
                      <tr key={r.key}>
                        <td className="py-2.5 pr-3">
                          <p className="text-slate-100 font-medium">{r.productName}</p>
                          <p className="text-[10.5px] text-slate-500">{r.category}</p>
                        </td>
                        <td className="py-2.5 pr-3 text-slate-300">
                          <span className="inline-flex items-center gap-1">
                            <Globe size={11} className="text-slate-500" /> {r.shopName}
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-300">{formatBDT(r.currentPrice)}</td>
                        <td className="py-2.5 pr-3 font-mono font-semibold text-slate-100">
                          {formatBDT(r.extractedPrice)}
                          {r.possibleDeal && (
                            <Badge variant="success" size="sm" className="ml-1.5 gap-1">
                              <Tag size={10} /> Deal?
                            </Badge>
                          )}
                        </td>
                        <td
                          className={`py-2.5 pr-3 font-mono ${r.changePct < 0 ? 'text-emerald-400' : 'text-rose-400'}`}
                        >
                          {r.changePct > 0 ? '+' : ''}
                          {r.changePct}%
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-slate-300">{Math.round(r.confidence * 100)}%</td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          {decision ? (
                            <Badge variant={decision === 'approved' ? 'success' : 'danger'} size="sm">
                              {decision === 'approved' ? 'Approved (demo)' : 'Rejected'}
                            </Badge>
                          ) : (
                            <div className="inline-flex gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                leftIcon={<CheckCircle2 size={12} />}
                                onClick={() => decide(r, 'approved')}
                              >
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                leftIcon={<XCircle size={12} />}
                                onClick={() => decide(r, 'rejected')}
                              >
                                Reject
                              </Button>
                            </div>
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

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Activity log */}
        <Card>
          <CardHeader
            title="Activity Log"
            subtitle="Latest 200 events (this browser)"
            action={
              <div className="flex items-center gap-1.5">
                <select
                  value={logFilter}
                  onChange={e => setLogFilter(e.target.value)}
                  className="px-2 py-1 rounded-md text-[11px] border outline-none"
                  style={selectStyle}
                >
                  <option value="all">All</option>
                  <option value="info">Info</option>
                  <option value="success">Success</option>
                  <option value="warn">Warnings</option>
                  <option value="error">Errors</option>
                </select>
                <Button size="sm" variant="ghost" leftIcon={<Trash2 size={12} />} onClick={clearLogs}>
                  Clear
                </Button>
              </div>
            }
          />
          <CardBody>
            {visibleLogs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No log entries yet.</p>
            ) : (
              <ul className="max-h-80 overflow-y-auto space-y-1.5 pr-1">
                {visibleLogs.map(l => (
                  <li key={l.id} className="text-[11.5px] leading-snug flex gap-2">
                    <span className="font-mono text-slate-500 shrink-0">{timeLabel(l.at)}</span>
                    <span className={`${LEVEL_STYLE[l.level] ?? 'text-slate-300'} break-words`}>{l.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* Run history */}
        <Card>
          <CardHeader title="Run History" subtitle="Last 20 runs (this browser)" />
          <CardBody>
            {runs.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center">No runs yet.</p>
            ) : (
              <div className="overflow-x-auto max-h-80 overflow-y-auto">
                <table className="w-full text-xs text-left">
                  <thead>
                    <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                      <th className="py-2 pr-2">Started</th>
                      <th className="py-2 pr-2">Trigger</th>
                      <th className="py-2 pr-2">Scanned</th>
                      <th className="py-2 pr-2">Changed</th>
                      <th className="py-2 pr-2">Errors</th>
                      <th className="py-2">Duration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800">
                    {runs.map(r => (
                      <tr key={r.id}>
                        <td className="py-2 pr-2 font-mono text-slate-300">{timeLabel(r.startedAt)}</td>
                        <td className="py-2 pr-2">
                          <Badge variant={r.trigger === 'auto' ? 'info' : 'default'} size="sm">
                            {r.trigger}
                          </Badge>
                          {r.stopped && (
                            <Badge variant="warning" size="sm" className="ml-1">
                              stopped
                            </Badge>
                          )}
                        </td>
                        <td className="py-2 pr-2 font-mono text-slate-300">{r.scanned}</td>
                        <td className="py-2 pr-2 font-mono text-slate-300">{r.changed}</td>
                        <td className={`py-2 pr-2 font-mono ${r.errors ? 'text-rose-400' : 'text-slate-300'}`}>
                          {r.errors}
                        </td>
                        <td className="py-2 font-mono text-slate-400">{(r.durationMs / 1000).toFixed(1)}s</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* Data sources */}
        <Card>
          <CardHeader
            title="Data Sources"
            subtitle="Shops the collector visits — untick to exclude, then save settings"
          />
          <CardBody>
            {shops.length === 0 ? (
              <p className="text-xs text-slate-400">No active shops.</p>
            ) : (
              <ul className="divide-y divide-slate-800">
                {shops.map(s => {
                  const enabled = !(config.disabledShopIds ?? []).includes(s.id)
                  const pages = products.reduce(
                    (n, p) => n + ((p.shopPrices ?? []).some(sp => sp.shopId === s.id) ? 1 : 0),
                    0
                  )
                  return (
                    <li key={s.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-slate-100">{s.name}</p>
                        <p className="text-[10.5px] text-slate-500 truncate">
                          {s.websiteUrl || 'No website URL'} · {pages} product pages
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleShop(s.id)}
                        className="w-4 h-4 accent-blue-500 shrink-0"
                        aria-label={`Include ${s.name}`}
                      />
                    </li>
                  )
                })}
              </ul>
            )}
          </CardBody>
        </Card>

        {/* How it works */}
        <Card>
          <CardHeader title="How the Collector Works" subtitle="Production pipeline this demo represents" />
          <CardBody>
            <ol className="space-y-2.5">
              {[
                [Timer, 'Schedule', 'A server cron job (or the Run Now button) starts a run at the chosen interval.'],
                [Globe, 'Fetch', 'Each enabled shop’s product page is downloaded (respecting robots.txt and a low request rate).'],
                [Bot, 'AI extraction', 'The AI model reads the page and returns JSON: price, stock status and any offer text, with a confidence score.'],
                [ShieldCheck, 'Validate & review', 'Prices are checked (BDT 100 – 2,000,000, sudden jumps flagged) and queued for admin approval.'],
                [Activity, 'Publish', 'Approved prices are inserted as NEW price_reports rows (history preserved). Trends, forecasts and deals update automatically.'],
              ].map(([Icon, title, text], i) => (
                <li key={title} className="flex gap-3">
                  <div className="w-7 h-7 rounded-lg bg-blue-500/15 text-blue-300 flex items-center justify-center shrink-0">
                    <Icon size={14} />
                  </div>
                  <div>
                    <p className="text-xs font-semibold text-slate-100">
                      {i + 1}. {title}
                    </p>
                    <p className="text-[11px] text-slate-400 leading-relaxed">{text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
