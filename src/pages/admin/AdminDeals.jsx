import { useState, useEffect } from 'react'
import {
  CheckCircle2,
  XCircle,
  ShieldCheck,
  ShieldAlert,
  Calendar,
  Sparkles,
  Plus,
  Trash2,
  X,
} from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { useAuth } from '../../context/authContextDef'
import {
  listAdminDeals,
  createManualDeal,
  reviewAdminDeal,
  deleteAdminDeal,
} from '../../services/adminPanelService'

export default function AdminDeals() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [deals, setDeals] = useState([])
  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [expiryMap, setExpiryMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  // Manual Deal Creation state
  const [showCreate, setShowCreate] = useState(false)
  const [creating, setCreating] = useState(false)
  const [form, setForm] = useState({
    productId: '',
    shopId: '',
    reportedPrice: '',
    referenceAverage: '',
    expiresAt: '',
    verified: true,
    notes: '',
  })

  const reload = async () => {
    setLoading(true)
    const res = await listAdminDeals()
    setDeals(res.data)
    setProducts(res.products ?? [])
    setShops(res.shops ?? [])
    setError(res.error)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    listAdminDeals().then(res => {
      if (!active) return
      setDeals(res.data)
      setProducts(res.products ?? [])
      setShops(res.shops ?? [])
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const filtered = deals.filter(d => statusFilter === 'ALL' || d.status === statusFilter)

  const handleSelectProduct = productId => {
    const prod = products.find(p => p.id === productId)
    setForm(f => ({
      ...f,
      productId,
      referenceAverage: prod?.avgPrice ? String(Math.round(prod.avgPrice)) : f.referenceAverage,
    }))
  }

  const handleCreate = async e => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setCreating(true)
    const res = await createManualDeal(form, actor)
    setCreating(false)
    if (res.error) {
      setError(res.error)
    } else {
      setMessage('New deal saved to Supabase.')
      setShowCreate(false)
      setForm({
        productId: '',
        shopId: '',
        reportedPrice: '',
        referenceAverage: '',
        expiresAt: '',
        verified: true,
        notes: '',
      })
      await reload()
    }
  }

  const handleAction = async (deal, decision, markVerified) => {
    setError(null)
    setMessage(null)
    const res = await reviewAdminDeal(
      deal,
      {
        decision,
        verified: markVerified,
        expiresAt: expiryMap[deal.id] || deal.expires_at || '',
      },
      actor
    )
    if (res.error) setError(res.error)
    else {
      setMessage(`Deal for "${deal.productName}" ${decision} (verified=${res.data.verified}).`)
      await reload()
    }
  }

  const handleDelete = async deal => {
    setError(null)
    setMessage(null)
    const res = await deleteAdminDeal(deal.id, actor)
    if (res.error) setError(res.error)
    else {
      setMessage(`Deleted deal for "${deal.productName}".`)
      await reload()
    }
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Manage Deals"
        subtitle="Create, approve, reject, expire, and audit deals stored in Supabase"
        actions={
          <Button
            size="sm"
            leftIcon={showCreate ? <X size={14} /> : <Plus size={14} />}
            onClick={() => setShowCreate(v => !v)}
          >
            {showCreate ? 'Cancel' : 'Create Deal'}
          </Button>
        }
      />

      <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 px-4 py-3 text-xs text-amber-200">
        <strong>Rule Enforced:</strong> Potential deals calculated from unverified price reports cannot be
        labeled <strong>Verified Deal</strong> until the underlying shop price report is verified.
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-2.5 text-xs text-rose-300">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} /> {message}
        </div>
      )}

      {showCreate && (
        <Card>
          <CardHeader title="Create Manual Deal" subtitle="Publish an approved deal directly to Best Deals" />
          <CardBody>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs text-slate-300 mb-1">Product</label>
                  <select
                    required
                    value={form.productId}
                    onChange={e => handleSelectProduct(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  >
                    <option value="">Select product…</option>
                    {products.map(p => (
                      <option key={p.id} value={p.id}>
                        [{p.category}] {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Retailer / Shop</label>
                  <select
                    required
                    value={form.shopId}
                    onChange={e => setForm(f => ({ ...f, shopId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  >
                    <option value="">Select shop…</option>
                    {shops.map(s => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.city})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Deal Offer Price (BDT)</label>
                  <input
                    type="number"
                    min="100"
                    required
                    value={form.reportedPrice}
                    onChange={e => setForm(f => ({ ...f, reportedPrice: e.target.value }))}
                    placeholder="e.g. 42000"
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Reference Market Average (BDT)</label>
                  <input
                    type="number"
                    min="100"
                    required
                    value={form.referenceAverage}
                    onChange={e => setForm(f => ({ ...f, referenceAverage: e.target.value }))}
                    placeholder="e.g. 48000"
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Expiration Date (optional)</label>
                  <input
                    type="date"
                    value={form.expiresAt}
                    onChange={e => setForm(f => ({ ...f, expiresAt: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>

                <div>
                  <label className="block text-xs text-slate-300 mb-1">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                    placeholder="Promo campaign or retailer link note"
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-200">
                <input
                  type="checkbox"
                  checked={form.verified}
                  onChange={e => setForm(f => ({ ...f, verified: e.target.checked }))}
                />
                Mark as Verified Deal (confirmed against retailer listing)
              </label>

              <Button type="submit" disabled={creating} size="sm" leftIcon={<Plus size={14} />}>
                {creating ? 'Publishing Deal…' : 'Publish Approved Deal'}
              </Button>
            </form>
          </CardBody>
        </Card>
      )}

      <div className="flex gap-2 flex-wrap">
        {['ALL', 'pending', 'approved', 'rejected'].map(st => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border capitalize cursor-pointer ${
              statusFilter === st
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-xs text-slate-400 py-8 text-center">Evaluating potential deals…</p>
      ) : filtered.length === 0 ? (
        <Card>
          <CardBody className="py-10 text-center text-xs text-slate-400">
            No deals match this filter.
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map(deal => {
            const isPersistedUuid = /^[0-9a-f-]{36}$/i.test(String(deal.id))
            return (
              <Card key={deal.id}>
                <CardBody className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="info" size="sm">
                        {deal.category}
                      </Badge>
                      <Badge
                        variant={
                          deal.status === 'approved'
                            ? 'success'
                            : deal.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                        className="capitalize"
                      >
                        {deal.status}
                      </Badge>
                      {deal.isExceptional && (
                        <Badge variant="warning" size="sm" className="gap-1">
                          <Sparkles size={11} /> ≥10% Below Avg
                        </Badge>
                      )}
                      {deal.sourceVerified ? (
                        <Badge variant="success" size="sm" className="gap-1">
                          <ShieldCheck size={11} /> Source Verified
                        </Badge>
                      ) : (
                        <Badge variant="danger" size="sm" className="gap-1">
                          <ShieldAlert size={11} /> Source Unverified
                        </Badge>
                      )}
                    </div>

                    <p className="text-sm font-semibold text-slate-100">
                      {deal.productName} — <span className="text-blue-300">{deal.shopName}</span>
                    </p>
                    <p className="text-xs text-slate-400 font-mono">
                      Offer: <strong className="text-emerald-400">{formatBDT(deal.reported_price)}</strong> • Ref Avg:{' '}
                      {formatBDT(deal.reference_average)} • Discount:{' '}
                      <strong className="text-amber-300">{deal.discount_pct}%</strong> (Save{' '}
                      {formatBDT(deal.savings_bdt)})
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0 flex-wrap">
                    <div className="flex items-center gap-1.5">
                      <Calendar size={13} className="text-slate-400" />
                      <input
                        type="date"
                        value={
                          expiryMap[deal.id] ?? (deal.expires_at ? String(deal.expires_at).slice(0, 10) : '')
                        }
                        onChange={e => setExpiryMap(prev => ({ ...prev, [deal.id]: e.target.value }))}
                        className="px-2.5 py-1.5 rounded-lg text-xs border outline-none"
                        style={{
                          backgroundColor: 'var(--color-navy-900)',
                          borderColor: 'var(--color-slate-700)',
                          color: 'var(--color-slate-100)',
                        }}
                        title="Deal expiration date"
                      />
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      <Button
                        size="sm"
                        disabled={!deal.sourceVerified}
                        title={
                          !deal.sourceVerified ? 'Unverified source report cannot be approved as verified' : ''
                        }
                        onClick={() => handleAction(deal, 'approved', true)}
                        leftIcon={<ShieldCheck size={12} />}
                      >
                        Approve Verified
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleAction(deal, 'approved', false)}
                      >
                        Approve Unverified
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => handleAction(deal, 'rejected', false)}
                        leftIcon={<XCircle size={12} />}
                      >
                        Reject
                      </Button>
                      {isPersistedUuid && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(deal)}
                          leftIcon={<Trash2 size={12} />}
                          title="Delete saved deal from Supabase"
                        >
                          Delete
                        </Button>
                      )}
                    </div>
                  </div>
                </CardBody>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
