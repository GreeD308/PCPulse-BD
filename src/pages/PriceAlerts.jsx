/**
 * Price Alerts – set target BDT price thresholds for tracked products.
 * Syncs with Supabase `price_alerts` table (RLS-scoped to auth.uid()) when
 * configured, or falls back to localStorage in Demo Mode.
 */

import { useState, useMemo, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Bell,
  BellOff,
  Plus,
  Trash2,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  X,
  Search,
  ChevronDown,
  LogIn,
  AlertTriangle,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { useAuth } from '../context/authContextDef'
import { useCatalogData } from '../hooks'
import {
  fetchPriceAlerts,
  createPriceAlert,
  togglePriceAlert,
  deletePriceAlert,
} from '../services/priceAlertService'

const fmt = n => `৳${Number(n).toLocaleString('en-BD')}`

function AlertStatusBadge({ product, targetPrice }) {
  const current = product.lowestPrice
  if (!current) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs"
        style={{ backgroundColor: 'rgba(148,163,184,0.1)', color: 'var(--color-slate-400)' }}
      >
        Awaiting price reports
      </span>
    )
  }

  const triggered = current <= targetPrice
  const diff = current - targetPrice
  const pct = ((diff / targetPrice) * 100).toFixed(1)

  if (triggered) {
    return (
      <span
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold"
        style={{ backgroundColor: 'rgba(74,222,128,0.15)', color: '#4ade80' }}
      >
        <CheckCircle2 size={11} /> Target reached!
      </span>
    )
  }
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs"
      style={{ backgroundColor: 'rgba(148,163,184,0.1)', color: 'var(--color-slate-400)' }}
    >
      {fmt(Math.abs(diff))} above target ({Math.abs(pct)}% away)
    </span>
  )
}

function AddAlertModal({ products, onAdd, onClose, existingProductIds }) {
  const [search, setSearch] = useState('')
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [targetInput, setTargetInput] = useState('')
  const [step, setStep] = useState('pick')
  const [saving, setSaving] = useState(false)
  const [modalError, setModalError] = useState(null)

  const filtered = useMemo(
    () =>
      products
        .filter(
          p =>
            !existingProductIds.includes(p.id) &&
            (search === '' ||
              p.name.toLowerCase().includes(search.toLowerCase()) ||
              p.model.toLowerCase().includes(search.toLowerCase()) ||
              p.category.toLowerCase().includes(search.toLowerCase()))
        )
        .slice(0, 25),
    [products, search, existingProductIds]
  )

  const handlePick = p => {
    setSelectedProduct(p)
    const base = p.lowestPrice || p.avgPrice || 10000
    setTargetInput(String(Math.max(100, Math.floor(base * 0.95))))
    setStep('set')
    setModalError(null)
  }

  const handleAdd = async () => {
    setSaving(true)
    setModalError(null)
    const err = await onAdd({
      productId: selectedProduct.id,
      targetPrice: targetInput,
    })
    setSaving(false)
    if (err) {
      setModalError(err)
    } else {
      onClose()
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border shadow-2xl flex flex-col max-h-[85vh]"
        style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--color-slate-700)' }}
        >
          <h3 className="text-sm font-semibold text-slate-100">
            {step === 'pick' ? 'Select a product' : 'Set target price'}
          </h3>
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10 transition-colors cursor-pointer">
            <X size={16} className="text-slate-400" />
          </button>
        </div>

        {step === 'pick' ? (
          <>
            <div className="px-5 pt-4 pb-3">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  placeholder="Search product name or category…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                  autoFocus
                />
              </div>
            </div>

            <div className="overflow-y-auto flex-1 px-5 pb-4 space-y-1.5">
              {filtered.length === 0 ? (
                <p className="text-sm text-center py-6 text-slate-500">
                  No products found (already tracked products are excluded)
                </p>
              ) : (
                filtered.map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handlePick(p)}
                    className="w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-all duration-150 hover:border-blue-500 cursor-pointer"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate text-slate-100">{p.name}</p>
                      <p className="text-xs mt-0.5 text-slate-400">
                        {p.category} · Lowest: {p.lowestPrice > 0 ? fmt(p.lowestPrice) : '—'}
                      </p>
                    </div>
                    <ChevronDown size={14} className="text-slate-500" style={{ transform: 'rotate(-90deg)' }} />
                  </button>
                ))
              )}
            </div>
          </>
        ) : (
          <div className="px-5 py-4 space-y-4">
            <div
              className="rounded-lg p-3 border"
              style={{ backgroundColor: 'var(--color-navy-900)', borderColor: 'var(--color-slate-700)' }}
            >
              <p className="text-sm font-semibold truncate text-slate-100">{selectedProduct.name}</p>
              <div className="flex items-center gap-4 mt-1 text-xs text-slate-400">
                <span>
                  Current lowest:{' '}
                  <strong className="text-emerald-400">
                    {selectedProduct.lowestPrice > 0 ? fmt(selectedProduct.lowestPrice) : '—'}
                  </strong>
                </span>
                <span>Avg: {selectedProduct.avgPrice > 0 ? fmt(selectedProduct.avgPrice) : '—'}</span>
              </div>
            </div>

            {modalError && (
              <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded p-2">
                {modalError}
              </p>
            )}

            <div>
              <label className="block text-xs font-medium mb-1.5 text-slate-300">
                Alert me when price drops to or below (BDT)
              </label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-slate-400">
                  ৳
                </span>
                <input
                  type="number"
                  min="100"
                  max="2000000"
                  value={targetInput}
                  onChange={e => setTargetInput(e.target.value)}
                  className="w-full pl-7 pr-3 py-2.5 rounded-lg text-sm border outline-none font-mono"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                  autoFocus
                />
              </div>
            </div>

            <div className="flex gap-2 pt-1">
              <Button variant="secondary" className="flex-1" onClick={() => setStep('pick')}>
                Back
              </Button>
              <Button className="flex-1" disabled={saving} onClick={handleAdd}>
                {saving ? 'Saving…' : 'Set Alert'}
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function AlertCard({ alert, product, onDelete, onToggle }) {
  if (!product) return null

  const triggered = product.lowestPrice > 0 && product.lowestPrice <= alert.targetPrice
  const change = product.change30d ?? 0

  return (
    <Card hoverable style={triggered ? { borderColor: 'rgba(74,222,128,0.4)' } : {}}>
      <CardBody>
        <div className="flex items-start gap-3">
          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
            style={{
              backgroundColor: triggered
                ? 'rgba(74,222,128,0.1)'
                : alert.active
                ? 'rgba(59,130,246,0.1)'
                : 'var(--color-navy-900)',
            }}
          >
            {alert.active ? (
              <Bell size={16} style={{ color: triggered ? '#4ade80' : 'var(--color-accent)' }} />
            ) : (
              <BellOff size={16} className="text-slate-500" />
            )}
          </div>

          <div className="flex-1 min-w-0">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <Link
                  to={`/products/${product.id}`}
                  className="text-sm font-semibold hover:underline line-clamp-1 text-slate-100"
                >
                  {product.name}
                </Link>
                <p className="text-xs mt-0.5 text-slate-400">
                  {product.category} · Added{' '}
                  {new Date(alert.createdAt).toLocaleDateString('en-BD', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                  })}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggle(alert)}
                  className="p-1.5 rounded hover:bg-white/10 transition-colors cursor-pointer"
                  title={alert.active ? 'Pause alert' : 'Activate alert'}
                >
                  {alert.active ? (
                    <BellOff size={14} className="text-slate-400" />
                  ) : (
                    <Bell size={14} className="text-blue-400" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => onDelete(alert.id)}
                  className="p-1.5 rounded hover:bg-red-900/40 transition-colors cursor-pointer"
                  title="Delete alert"
                >
                  <Trash2 size={14} className="text-rose-400" />
                </button>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm">
              <div>
                <span className="text-xs text-slate-500">Target </span>
                <span className="font-bold font-mono text-blue-400">{fmt(alert.targetPrice)}</span>
              </div>
              <div>
                <span className="text-xs text-slate-500">Current lowest </span>
                <span
                  className={`font-semibold font-mono ${
                    triggered ? 'text-emerald-400' : 'text-slate-200'
                  }`}
                >
                  {product.lowestPrice > 0 ? fmt(product.lowestPrice) : '—'}
                </span>
              </div>
              <div className="flex items-center gap-1">
                {change <= 0 ? (
                  <TrendingDown size={12} className="text-emerald-400" />
                ) : (
                  <TrendingUp size={12} className="text-rose-400" />
                )}
                <span
                  className={`text-xs font-medium ${
                    change <= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {change > 0 ? '+' : ''}
                  {change}% (30d)
                </span>
              </div>
            </div>

            <div className="mt-2">
              {alert.active ? (
                <AlertStatusBadge product={product} targetPrice={alert.targetPrice} />
              ) : (
                <span
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs text-slate-500"
                  style={{ backgroundColor: 'rgba(148,163,184,0.1)' }}
                >
                  <BellOff size={10} /> Paused
                </span>
              )}
            </div>
          </div>
        </div>
      </CardBody>
    </Card>
  )
}

export default function PriceAlerts() {
  const { isDemoMode, isAuthenticated, user } = useAuth()
  const { products } = useCatalogData()

  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [feedback, setFeedback] = useState(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [filter, setFilter] = useState('all')

  const loadAlerts = useCallback(async () => {
    setLoading(true)
    setError(null)
    const res = await fetchPriceAlerts(user?.id)
    setAlerts(res.data)
    setError(res.error)
    setLoading(false)
  }, [user?.id])

  useEffect(() => {
    let active = true
    fetchPriceAlerts(user?.id).then(res => {
      if (!active) return
      setAlerts(res.data)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [user?.id])

  const findProduct = useCallback(
    pid => products.find(p => p.id === pid || p.slug === pid) ?? null,
    [products]
  )

  const handleAdd = async ({ productId, targetPrice }) => {
    setFeedback(null)
    const res = await createPriceAlert({ productId, targetPrice, userId: user?.id })
    if (res.error) {
      return res.error
    }
    setFeedback('Price alert saved.')
    await loadAlerts()
    return null
  }

  const handleDelete = async id => {
    setError(null)
    const res = await deletePriceAlert({ alertId: id, userId: user?.id })
    if (res.error) {
      setError(res.error)
    } else {
      await loadAlerts()
    }
  }

  const handleToggle = async alert => {
    setError(null)
    const res = await togglePriceAlert({
      alertId: alert.id,
      isActive: !alert.active,
      userId: user?.id,
    })
    if (res.error) {
      setError(res.error)
    } else {
      await loadAlerts()
    }
  }

  const existingProductIds = alerts.map(a => a.productId)

  const triggered = alerts.filter(a => {
    const p = findProduct(a.productId)
    return a.active && p && p.lowestPrice > 0 && p.lowestPrice <= a.targetPrice
  })

  const filtered = useMemo(() => {
    return alerts.filter(a => {
      const p = findProduct(a.productId)
      if (!p) return false
      if (filter === 'triggered') return a.active && p.lowestPrice > 0 && p.lowestPrice <= a.targetPrice
      if (filter === 'active') return a.active && (!p.lowestPrice || p.lowestPrice > a.targetPrice)
      if (filter === 'paused') return !a.active
      return true
    })
  }, [alerts, filter, findProduct])

  const requiresSignIn = !isDemoMode && !isAuthenticated

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Price Alerts"
        subtitle={
          isDemoMode
            ? 'Track BDT target prices locally in your browser (Demo Mode)'
            : 'Manage your Supabase-synced target BDT price alerts'
        }
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={isDemoMode ? 'warning' : 'success'} size="sm">
              {isDemoMode ? 'Demo Mode' : 'Supabase Live'}
            </Badge>
            <Button
              size="sm"
              leftIcon={<Plus size={14} />}
              disabled={requiresSignIn}
              onClick={() => setModalOpen(true)}
            >
              Add Alert
            </Button>
          </div>
        }
      />

      {requiresSignIn && (
        <Card>
          <CardBody className="py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-100">Sign in to manage personal price alerts</p>
              <p className="text-xs text-slate-400">
                Alerts are scoped to your authenticated Supabase account via Row Level Security.
              </p>
            </div>
            <Link to="/auth">
              <Button size="sm" leftIcon={<LogIn size={14} />}>
                Sign In / Sign Up
              </Button>
            </Link>
          </CardBody>
        </Card>
      )}

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle size={14} />
          <span>{error}</span>
        </div>
      )}

      {feedback && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} />
          <span>{feedback}</span>
        </div>
      )}

      {!requiresSignIn && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { label: 'Total Alerts', value: alerts.length, color: 'var(--color-slate-100)' },
              { label: 'Active', value: alerts.filter(a => a.active).length, color: 'var(--color-accent)' },
              { label: 'Triggered', value: triggered.length, color: '#4ade80' },
              { label: 'Paused', value: alerts.filter(a => !a.active).length, color: 'var(--color-slate-400)' },
            ].map(s => (
              <Card key={s.label}>
                <CardBody className="py-3">
                  <p className="text-xs text-slate-400">{s.label}</p>
                  <p className="text-2xl font-bold font-mono mt-0.5" style={{ color: s.color }}>
                    {s.value}
                  </p>
                </CardBody>
              </Card>
            ))}
          </div>

          {triggered.length > 0 && (
            <div
              className="rounded-xl p-4 border flex items-start gap-3"
              style={{
                backgroundColor: 'rgba(74,222,128,0.07)',
                borderColor: 'rgba(74,222,128,0.35)',
              }}
            >
              <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold text-emerald-400">
                  {triggered.length} alert{triggered.length > 1 ? 's' : ''} triggered!
                </p>
                <p className="text-xs mt-0.5 text-slate-400">
                  The highlighted products are currently at or below your target BDT threshold.
                </p>
              </div>
            </div>
          )}

          {alerts.length > 0 && (
            <div className="flex gap-1.5 flex-wrap">
              {[
                { key: 'all', label: `All (${alerts.length})` },
                { key: 'triggered', label: `Triggered (${triggered.length})` },
                {
                  key: 'active',
                  label: `Watching (${alerts.filter(a => {
                    const p = findProduct(a.productId)
                    return a.active && p && (!p.lowestPrice || p.lowestPrice > a.targetPrice)
                  }).length})`,
                },
                { key: 'paused', label: `Paused (${alerts.filter(a => !a.active).length})` },
              ].map(tab => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium border transition-all cursor-pointer"
                  style={{
                    backgroundColor: filter === tab.key ? 'var(--color-accent)' : 'var(--color-navy-800)',
                    borderColor: filter === tab.key ? 'var(--color-accent)' : 'var(--color-slate-700)',
                    color: filter === tab.key ? '#fff' : 'var(--color-slate-300)',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <Card>
              <CardBody className="py-12 text-center text-sm text-slate-400">
                Loading price alerts…
              </CardBody>
            </Card>
          ) : alerts.length === 0 ? (
            <Card>
              <CardBody>
                <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                  <Bell size={40} className="text-slate-600" />
                  <p className="text-sm font-medium text-slate-300">No price alerts yet</p>
                  <p className="text-xs max-w-xs text-slate-500">
                    Add an alert to track when a product drops below your target BDT price.
                  </p>
                  <Button size="sm" leftIcon={<Plus size={14} />} onClick={() => setModalOpen(true)}>
                    Add your first alert
                  </Button>
                </div>
              </CardBody>
            </Card>
          ) : filtered.length === 0 ? (
            <Card>
              <CardBody>
                <p className="text-sm text-center py-8 text-slate-500">
                  No alerts match this filter.
                </p>
              </CardBody>
            </Card>
          ) : (
            <div className="space-y-3">
              {filtered.map(alert => (
                <AlertCard
                  key={alert.id}
                  alert={alert}
                  product={findProduct(alert.productId)}
                  onDelete={handleDelete}
                  onToggle={handleToggle}
                />
              ))}
            </div>
          )}
        </>
      )}

      {modalOpen && (
        <AddAlertModal
          products={products}
          onAdd={handleAdd}
          onClose={() => setModalOpen(false)}
          existingProductIds={existingProductIds}
        />
      )}
    </div>
  )
}
