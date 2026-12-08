import { useState, useEffect, useCallback } from 'react'
import { Edit3, Trash2, ShieldCheck, ShieldAlert, X, CheckCircle2, History } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { useAuth } from '../../context/authContextDef'
import {
  listAdminProducts,
  listAdminShops,
  listPriceHistory,
  correctPriceHistoryRecord,
  deletePriceHistoryRecord,
} from '../../services/adminPanelService'

export default function AdminPriceHistory() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [records, setRecords] = useState([])
  const [auditLogs, setAuditLogs] = useState([])

  const [productId, setProductId] = useState('ALL')
  const [shopId, setShopId] = useState('ALL')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const [editing, setEditing] = useState(null)
  const [editPrice, setEditPrice] = useState('')
  const [editStatus, setEditStatus] = useState('approved')
  const [editVerified, setEditVerified] = useState(true)
  const [editReason, setEditReason] = useState('')

  const reload = useCallback(async () => {
    setLoading(true)
    const res = await listPriceHistory({ productId, shopId, dateFrom, dateTo })
    setRecords(res.data)
    setAuditLogs(res.auditLogs)
    setError(res.error)
    setLoading(false)
  }, [productId, shopId, dateFrom, dateTo])

  useEffect(() => {
    let active = true
    Promise.all([
      listAdminProducts(),
      listAdminShops(),
      listPriceHistory({ productId, shopId, dateFrom, dateTo }),
    ]).then(([pRes, sRes, hRes]) => {
      if (!active) return
      setProducts(pRes.data)
      setShops(sRes.data)
      setRecords(hRes.data)
      setAuditLogs(hRes.auditLogs)
      setError(hRes.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [productId, shopId, dateFrom, dateTo])

  const handleSaveCorrection = async e => {
    e.preventDefault()
    if (!editing) return
    setError(null)
    setMessage(null)
    const res = await correctPriceHistoryRecord(
      editing.id,
      {
        price: editPrice,
        status: editStatus,
        verified: editVerified,
      },
      editReason,
      actor
    )
    if (res.error) setError(res.error)
    else {
      setEditing(null)
      setMessage('Historical record corrected and audit log recorded.')
      await reload()
    }
  }

  const handleDelete = async rec => {
    setError(null)
    const res = await deletePriceHistoryRecord(rec.id, 'Removed invalid historical price entry', actor)
    if (res.error) setError(res.error)
    else {
      setMessage('Invalid record deleted and logged in audit trail.')
      await reload()
    }
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Price History & Audit Trail"
        subtitle="Inspect all historical price observations, filter records, and correct or remove invalid entries with audit logging"
      />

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

      {/* Filters */}
      <Card>
        <CardBody className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Filter by Product</label>
            <select
              value={productId}
              onChange={e => setProductId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
                color: 'var(--color-slate-100)',
              }}
            >
              <option value="ALL">All Products</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.model}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Filter by Shop</label>
            <select
              value={shopId}
              onChange={e => setShopId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
                color: 'var(--color-slate-100)',
              }}
            >
              <option value="ALL">All Shops</option>
              {shops.map(s => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">From Date</label>
            <input
              type="date"
              value={dateFrom}
              onChange={e => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
                color: 'var(--color-slate-100)',
              }}
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">To Date</label>
            <input
              type="date"
              value={dateTo}
              onChange={e => setDateTo(e.target.value)}
              className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
                color: 'var(--color-slate-100)',
              }}
            />
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={`Historical Price Records (${records.length})`} />
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading price history…</p>
          ) : records.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No records match selected filters.</p>
          ) : (
            <div className="overflow-x-auto max-h-[460px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="sticky top-0" style={{ backgroundColor: 'var(--color-navy-800)' }}>
                  <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Product</th>
                    <th className="py-2.5 pr-3">Shop</th>
                    <th className="py-2.5 pr-3">Price</th>
                    <th className="py-2.5 pr-3">Status & Audit</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {records.slice(0, 120).map(rec => (
                    <tr key={rec.id} className="hover:bg-slate-800/30">
                      <td className="py-2.5 pr-3 text-slate-400 whitespace-nowrap font-mono">
                        {String(rec.reported_at).slice(0, 10)}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-200 font-medium max-w-[200px] truncate">
                        {rec.productName}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-300">{rec.shopName}</td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-blue-300">
                        {formatBDT(rec.price)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge
                            variant={
                              rec.status === 'approved'
                                ? 'success'
                                : rec.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                            }
                            size="sm"
                          >
                            {rec.status}
                          </Badge>
                          {rec.verified ? (
                            <ShieldCheck size={12} className="text-emerald-400" />
                          ) : (
                            <ShieldAlert size={12} className="text-amber-400" />
                          )}
                          {rec.edit_reason && (
                            <span className="text-[10px] text-amber-300">Edited: {rec.edit_reason}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Edit3 size={11} />}
                            onClick={() => {
                              setEditing(rec)
                              setEditPrice(String(rec.price))
                              setEditStatus(rec.status)
                              setEditVerified(rec.verified === true)
                              setEditReason('')
                            }}
                          >
                            Correct
                          </Button>
                          <Button
                            variant="danger"
                            size="sm"
                            leftIcon={<Trash2 size={11} />}
                            onClick={() => handleDelete(rec)}
                          >
                            Delete
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Audit Trail Log */}
      <Card>
        <CardHeader
          title="Recent Audit Trail Entries"
          subtitle="Tracks corrections and deletions with actor & reason"
          action={<History size={15} className="text-slate-400" />}
        />
        <CardBody className="space-y-2 max-h-64 overflow-y-auto">
          {auditLogs.slice(0, 15).map(log => (
            <div
              key={log.id}
              className="rounded-lg border px-3 py-2 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
              }}
            >
              <div>
                <span className="font-mono text-blue-300 font-semibold mr-2">{log.action}</span>
                <span className="text-slate-200">{log.summary}</span>
                {log.reason && <span className="text-slate-400 ml-2">({log.reason})</span>}
              </div>
              <span className="text-[11px] text-slate-500 font-mono shrink-0">
                {new Date(log.created_at).toLocaleString('en-BD')}
              </span>
            </div>
          ))}
        </CardBody>
      </Card>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
          <form
            onSubmit={handleSaveCorrection}
            className="w-full max-w-md rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Correct Historical Record</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Corrected Price (BDT)</label>
              <input
                type="number"
                required
                min="100"
                max="2000000"
                value={editPrice}
                onChange={e => setEditPrice(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border font-mono"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Status</label>
              <select
                value={editStatus}
                onChange={e => setEditStatus(e.target.value)}
                className="w-full px-3 py-2 rounded-lg text-sm border"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              >
                <option value="approved">Approved</option>
                <option value="pending">Pending</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={editVerified}
                disabled={editStatus !== 'approved'}
                onChange={e => setEditVerified(e.target.checked)}
              />
              Verified (only valid when Approved)
            </label>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Mandatory Audit Reason</label>
              <input
                required
                value={editReason}
                onChange={e => setEditReason(e.target.value)}
                placeholder="e.g. Fixed typo from receipt check"
                className="w-full px-3 py-2 rounded-lg text-xs border"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" size="sm">
                Save Correction
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
