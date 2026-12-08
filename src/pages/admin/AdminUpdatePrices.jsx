import { useState, useEffect } from 'react'
import { PlusCircle, Upload, CheckCircle2, AlertTriangle, RefreshCw } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { useAuth } from '../../context/authContextDef'
import {
  listAdminProducts,
  listAdminShops,
  createAdminPriceRecord,
} from '../../services/adminPanelService'
import { ALLOWED_STOCK_STATUSES, validateEvidenceFile } from '../../utils/validation'

function toLocalDatetimeInput(date = new Date()) {
  const offsetMs = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - offsetMs).toISOString().slice(0, 16)
}

export default function AdminUpdatePrices() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [products, setProducts] = useState([])
  const [shops, setShops] = useState([])
  const [productId, setProductId] = useState('')
  const [shopId, setShopId] = useState('')
  const [price, setPrice] = useState('')
  const [reportedAt, setReportedAt] = useState(() => toLocalDatetimeInput())
  const [sourceUrl, setSourceUrl] = useState('')
  const [stockStatus, setStockStatus] = useState('In Stock')
  const [warranty, setWarranty] = useState('Official Warranty')
  const [verified, setVerified] = useState(true)
  const [notes, setNotes] = useState('')
  const [evidenceFile, setEvidenceFile] = useState(null)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [successInfo, setSuccessInfo] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([listAdminProducts(), listAdminShops()]).then(([pRes, sRes]) => {
      if (!active) return
      setProducts(pRes.data)
      setShops(sRes.data)
      if (pRes.data[0]) setProductId(pRes.data[0].id)
      if (sRes.data[0]) setShopId(sRes.data[0].id)
    })
    return () => {
      active = false
    }
  }, [])

  const handleFile = e => {
    const file = e.target.files?.[0] ?? null
    setError(null)
    if (file) {
      const check = validateEvidenceFile(file)
      if (!check.valid) {
        setError(check.error)
        setEvidenceFile(null)
        return
      }
    }
    setEvidenceFile(file)
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setError(null)
    setSuccessInfo(null)
    setSaving(true)

    const res = await createAdminPriceRecord(
      {
        productId,
        shopId,
        price,
        stockStatus,
        warranty,
        reportedAt: reportedAt ? new Date(reportedAt).toISOString() : new Date().toISOString(),
        sourceUrl,
        notes,
        status: 'approved',
        verified,
      },
      evidenceFile,
      actor
    )

    setSaving(false)
    if (res.error) {
      setError(res.error)
    } else {
      const pRes = await listAdminProducts()
      setProducts(pRes.data)
      const updated = pRes.data.find(p => p.id === productId)
      setSuccessInfo({
        price: Number(price),
        productName: updated?.name ?? productId,
        newAvg: updated?.avgPrice ?? 0,
        newLowest: updated?.lowestPrice ?? 0,
        obsCount: updated?.observationCount ?? 0,
        marketStatus: updated?.marketStatus ?? 'Updated',
      })
      setPrice('')
      setNotes('')
      setEvidenceFile(null)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <PageHeader
        title="Update Prices (Append Historical Record)"
        subtitle="Every price entry creates a NEW historical observation and automatically recalculates public market analytics — previous records are never overwritten"
      />

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle size={14} /> {error}
        </div>
      )}

      {successInfo && (
        <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-4 text-xs text-emerald-200 space-y-1.5">
          <p className="font-semibold text-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 size={15} /> New Historical Record Appended & Market Recalculated
          </p>
          <p>
            Recorded <strong>{formatBDT(successInfo.price)}</strong> for{' '}
            <strong>{successInfo.productName}</strong>. Public metrics updated automatically: Avg{' '}
            <strong className="font-mono">{formatBDT(successInfo.newAvg)}</strong> • Lowest{' '}
            <strong className="font-mono">{formatBDT(successInfo.newLowest)}</strong> • Status:{' '}
            <strong>{successInfo.marketStatus}</strong> ({successInfo.obsCount} total observations).
          </p>
        </div>
      )}

      <Card>
        <CardHeader
          title="New Price Entry"
          subtitle="Approved entries feed public averages, charts, deals evaluation, and forecasts"
          action={
            <Badge variant="info" size="sm" className="gap-1">
              <RefreshCw size={11} /> Append-Only History
            </Badge>
          }
        />
        <CardBody>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Product</label>
                <select
                  value={productId}
                  onChange={e => setProductId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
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
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Shop</label>
                <select
                  value={shopId}
                  onChange={e => setShopId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                >
                  {shops.map(s => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.city})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Price (BDT)</label>
                <input
                  type="number"
                  min="100"
                  max="2000000"
                  required
                  value={price}
                  onChange={e => setPrice(e.target.value)}
                  placeholder="e.g. 38500"
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none font-mono"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Date & Time</label>
                <input
                  type="datetime-local"
                  value={reportedAt}
                  onChange={e => setReportedAt(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Source URL</label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={e => setSourceUrl(e.target.value)}
                  placeholder="https://retailer-page-url..."
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Stock Status</label>
                <select
                  value={stockStatus}
                  onChange={e => setStockStatus(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                >
                  {ALLOWED_STOCK_STATUSES.map(st => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">
                  Optional Evidence Image (JPG, PNG, WebP ≤ 5MB)
                </label>
                <label
                  className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed text-xs text-slate-300 cursor-pointer"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-600)',
                  }}
                >
                  <Upload size={14} className="text-blue-400" />
                  <span className="truncate">{evidenceFile ? evidenceFile.name : 'Attach evidence image…'}</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleFile} className="hidden" />
                </label>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1">Warranty</label>
                <input
                  type="text"
                  value={warranty}
                  onChange={e => setWarranty(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1">Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={e => setNotes(e.target.value)}
                placeholder="Verification method, promotion details, or store branch note…"
                className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={verified}
                onChange={e => setVerified(e.target.checked)}
              />
              Mark price record as Verified (requires receipt/retailer confirmation)
            </label>

            <Button type="submit" disabled={saving} leftIcon={<PlusCircle size={15} />}>
              {saving ? 'Saving & Recalculating…' : 'Append Price Record & Update Market'}
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}
