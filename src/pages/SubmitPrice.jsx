import { useState, useEffect, useCallback } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Upload,
  CheckCircle2,
  AlertTriangle,
  Clock,
  Trash2,
  Edit3,
  ShieldCheck,
  ShieldAlert,
  Image as ImageIcon,
  LogIn,
  X,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { formatBDT } from '../utils/format'
import { useAuth } from '../context/authContextDef'
import { useCatalogData } from '../hooks'
import {
  submitPriceReport,
  fetchMyPriceReports,
  updateMyPriceReport,
  deleteMyPriceReport,
  getEvidenceSignedUrl,
} from '../services/priceReportService'
import {
  ALLOWED_STOCK_STATUSES,
  validateEvidenceFile,
} from '../utils/validation'

export default function SubmitPrice() {
  const [searchParams] = useSearchParams()
  const preselectedProduct = searchParams.get('product') ?? ''

  const { isDemoMode, isAuthenticated, user } = useAuth()
  const { products, shops, loading: catalogLoading } = useCatalogData()

  const [productId, setProductId] = useState(preselectedProduct)
  const [shopId, setShopId] = useState('')
  const [price, setPrice] = useState('')
  const [stockStatus, setStockStatus] = useState('In Stock')
  const [warranty, setWarranty] = useState('Official Warranty')
  const [reportedAt, setReportedAt] = useState(() => new Date().toISOString().slice(0, 10))
  const [notes, setNotes] = useState('')
  const [evidenceFile, setEvidenceFile] = useState(null)
  const [evidenceError, setEvidenceError] = useState(null)

  const [submitting, setSubmitting] = useState(false)
  const [formErrors, setFormErrors] = useState({})
  const [submitError, setSubmitError] = useState(null)
  const [submitSuccess, setSubmitSuccess] = useState(null)

  const [myReports, setMyReports] = useState([])
  const [reportsLoading, setReportsLoading] = useState(true)
  const [reportsError, setReportsError] = useState(null)

  // Edit modal state for pending submissions
  const [editingReport, setEditingReport] = useState(null)
  const [editPrice, setEditPrice] = useState('')
  const [editStock, setEditStock] = useState('In Stock')
  const [editNotes, setEditNotes] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState(null)

  // Evidence preview URL modal
  const [previewUrl, setPreviewUrl] = useState(null)

  const effectiveProductId = productId || products[0]?.id || ''
  const effectiveShopId = shopId || shops[0]?.id || ''

  const loadMyReports = useCallback(async () => {
    setReportsLoading(true)
    setReportsError(null)
    const res = await fetchMyPriceReports(user?.id)
    setMyReports(res.data)
    setReportsError(res.error)
    setReportsLoading(false)
  }, [user?.id])

  useEffect(() => {
    let active = true
    fetchMyPriceReports(user?.id).then(res => {
      if (!active) return
      setMyReports(res.data)
      setReportsError(res.error)
      setReportsLoading(false)
    })
    return () => {
      active = false
    }
  }, [user?.id])

  const handleFileChange = e => {
    const file = e.target.files?.[0] ?? null
    setEvidenceError(null)
    if (file) {
      const check = validateEvidenceFile(file)
      if (!check.valid) {
        setEvidenceError(check.error)
        setEvidenceFile(null)
        return
      }
    }
    setEvidenceFile(file)
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setFormErrors({})
    setSubmitError(null)
    setSubmitSuccess(null)

    setSubmitting(true)
    try {
      const res = await submitPriceReport(
        {
          productId: effectiveProductId,
          shopId: effectiveShopId,
          price,
          stockStatus,
          warranty,
          reportedAt,
          notes,
        },
        evidenceFile,
        user?.id
      )

      if (res.error) {
        setFormErrors(res.errors ?? {})
        setSubmitError(res.error)
      } else {
        setSubmitSuccess(
          isDemoMode
            ? 'Sample report saved locally in Demo Mode as Pending Review.'
            : 'Price report submitted! It is now Pending administrator verification.'
        )
        setPrice('')
        setNotes('')
        setEvidenceFile(null)
        await loadMyReports()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const openEdit = report => {
    setEditingReport(report)
    setEditPrice(String(report.price))
    setEditStock(report.stock_status || 'In Stock')
    setEditNotes(report.notes || '')
    setEditError(null)
  }

  const handleSaveEdit = async () => {
    if (!editingReport) return
    setEditSaving(true)
    setEditError(null)
    const res = await updateMyPriceReport(
      editingReport.id,
      {
        price: editPrice,
        stockStatus: editStock,
        notes: editNotes,
      },
      user?.id
    )
    setEditSaving(false)
    if (res.error) {
      setEditError(res.error)
    } else {
      setEditingReport(null)
      await loadMyReports()
    }
  }

  const handleDelete = async report => {
    const res = await deleteMyPriceReport(report.id, report.evidence_path, user?.id)
    if (res.error) {
      setReportsError(res.error)
    } else {
      await loadMyReports()
    }
  }

  const handleViewEvidence = async path => {
    const { url, error } = await getEvidenceSignedUrl(path)
    if (error) {
      setReportsError(error)
    } else if (url) {
      setPreviewUrl(url)
    }
  }

  const requiresSignIn = !isDemoMode && !isAuthenticated

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Submit a Price Report"
        subtitle="Report observed retail BDT prices with optional receipt/screenshot evidence for admin verification"
        actions={
          <Badge variant={isDemoMode ? 'warning' : 'info'} size="sm">
            {isDemoMode ? 'Demo Mode (Local Storage)' : 'Supabase Live'}
          </Badge>
        }
      />

      {requiresSignIn && (
        <Card>
          <CardBody className="py-8 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-100">
                Sign in required to submit live price reports
              </p>
              <p className="text-xs text-slate-400">
                Supabase Row Level Security requires an authenticated account to insert reports and upload evidence images.
              </p>
            </div>
            <Link to="/auth">
              <Button leftIcon={<LogIn size={14} />}>Sign In / Sign Up</Button>
            </Link>
          </CardBody>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Submission Form */}
        <div className="lg:col-span-5">
          <Card>
            <CardHeader
              title="New Price Report"
              subtitle="All submissions start as Pending and Unverified"
            />
            <CardBody>
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {submitError && (
                  <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs text-rose-300 flex items-start gap-2">
                    <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                    <span>{submitError}</span>
                  </div>
                )}

                {submitSuccess && (
                  <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2 text-xs text-emerald-300 flex items-start gap-2">
                    <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                    <span>{submitSuccess}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="sub-product" className="block text-xs font-medium text-slate-300 mb-1">
                    Product
                  </label>
                  <select
                    id="sub-product"
                    value={effectiveProductId}
                    onChange={e => setProductId(e.target.value)}
                    disabled={catalogLoading || requiresSignIn}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: formErrors.productId ? 'var(--color-danger)' : 'var(--color-slate-700)',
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
                  <label htmlFor="sub-shop" className="block text-xs font-medium text-slate-300 mb-1">
                    Retailer / Shop
                  </label>
                  <select
                    id="sub-shop"
                    value={effectiveShopId}
                    onChange={e => setShopId(e.target.value)}
                    disabled={catalogLoading || requiresSignIn}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: formErrors.shopId ? 'var(--color-danger)' : 'var(--color-slate-700)',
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sub-price" className="block text-xs font-medium text-slate-300 mb-1">
                      Observed Price (BDT)
                    </label>
                    <input
                      id="sub-price"
                      type="number"
                      min="100"
                      max="2000000"
                      step="1"
                      required
                      value={price}
                      onChange={e => setPrice(e.target.value)}
                      disabled={requiresSignIn}
                      placeholder="e.g. 67500"
                      className="w-full px-3 py-2 rounded-lg text-sm border outline-none font-mono"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: formErrors.price ? 'var(--color-danger)' : 'var(--color-slate-700)',
                        color: 'var(--color-slate-100)',
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="sub-stock" className="block text-xs font-medium text-slate-300 mb-1">
                      Stock Status
                    </label>
                    <select
                      id="sub-stock"
                      value={stockStatus}
                      onChange={e => setStockStatus(e.target.value)}
                      disabled={requiresSignIn}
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

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="sub-warranty" className="block text-xs font-medium text-slate-300 mb-1">
                      Warranty
                    </label>
                    <input
                      id="sub-warranty"
                      type="text"
                      value={warranty}
                      onChange={e => setWarranty(e.target.value)}
                      disabled={requiresSignIn}
                      className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: 'var(--color-slate-700)',
                        color: 'var(--color-slate-100)',
                      }}
                    />
                  </div>

                  <div>
                    <label htmlFor="sub-date" className="block text-xs font-medium text-slate-300 mb-1">
                      Observed Date
                    </label>
                    <input
                      id="sub-date"
                      type="date"
                      value={reportedAt}
                      onChange={e => setReportedAt(e.target.value)}
                      disabled={requiresSignIn}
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
                  <label htmlFor="sub-evidence" className="block text-xs font-medium text-slate-300 mb-1">
                    Evidence Image (JPG, PNG, WebP • Max 5 MB)
                  </label>
                  <label
                    htmlFor="sub-evidence"
                    className="flex items-center gap-2 px-3 py-2.5 rounded-lg border border-dashed cursor-pointer hover:border-blue-500/70 transition-colors text-xs text-slate-300"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: evidenceError ? 'var(--color-danger)' : 'var(--color-slate-600)',
                    }}
                  >
                    <Upload size={14} className="text-blue-400 shrink-0" />
                    <span className="truncate">
                      {evidenceFile ? evidenceFile.name : 'Choose receipt photo or product price screenshot…'}
                    </span>
                    <input
                      id="sub-evidence"
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      disabled={requiresSignIn}
                      className="hidden"
                    />
                  </label>
                  {evidenceError && (
                    <p className="text-xs text-rose-400 mt-1">{evidenceError}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="sub-notes" className="block text-xs font-medium text-slate-300 mb-1">
                    Notes (Optional)
                  </label>
                  <textarea
                    id="sub-notes"
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={e => setNotes(e.target.value)}
                    disabled={requiresSignIn}
                    placeholder="e.g. Multiplan branch cash price or store promotion…"
                    className="w-full px-3 py-2 rounded-lg text-xs border outline-none resize-none"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={submitting || requiresSignIn || catalogLoading}
                  className="w-full"
                >
                  {submitting ? 'Submitting Report…' : 'Submit for Verification'}
                </Button>
              </form>
            </CardBody>
          </Card>
        </div>

        {/* My Submissions List */}
        <div className="lg:col-span-7">
          <Card>
            <CardHeader
              title="My Price Submissions"
              subtitle="Edit pending reports or delete pending/rejected entries"
            />
            <CardBody className="space-y-3">
              {reportsError && (
                <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2 text-xs text-rose-300">
                  {reportsError}
                </div>
              )}

              {reportsLoading ? (
                <p className="text-xs text-slate-400 py-8 text-center">Loading your submissions…</p>
              ) : myReports.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Clock size={30} className="mx-auto text-slate-500" />
                  <p className="text-sm font-medium text-slate-300">No submissions yet</p>
                  <p className="text-xs text-slate-500">
                    Submit a price observation using the form to track verification status here.
                  </p>
                </div>
              ) : (
                myReports.map(rep => {
                  const statusVariant =
                    rep.status === 'approved'
                      ? 'success'
                      : rep.status === 'rejected'
                      ? 'danger'
                      : 'warning'
                  const canEdit = rep.status === 'pending'
                  const canDelete = rep.status === 'pending' || rep.status === 'rejected'

                  return (
                    <div
                      key={rep.id}
                      className="rounded-xl border p-4 space-y-2.5"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: 'var(--color-slate-700)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <p className="text-sm font-semibold text-slate-100">{rep.productName}</p>
                          <p className="text-xs text-slate-400">
                            {rep.shopName} • {rep.stock_status} • {new Date(rep.reported_at).toLocaleDateString('en-BD')}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <Badge variant={statusVariant} size="sm" className="capitalize">
                            {rep.status}
                          </Badge>
                          {rep.verified ? (
                            <Badge variant="success" size="sm" className="gap-1">
                              <ShieldCheck size={11} /> Verified
                            </Badge>
                          ) : (
                            <Badge variant="default" size="sm" className="gap-1">
                              <ShieldAlert size={11} /> Unverified
                            </Badge>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                        <span className="text-base font-bold font-mono text-blue-300">
                          {formatBDT(rep.price)}
                        </span>

                        <div className="flex items-center gap-1.5">
                          {rep.evidence_path && !isDemoMode && (
                            <Button
                              variant="ghost"
                              size="sm"
                              leftIcon={<ImageIcon size={12} />}
                              onClick={() => handleViewEvidence(rep.evidence_path)}
                            >
                              Evidence
                            </Button>
                          )}
                          {canEdit && (
                            <Button
                              variant="secondary"
                              size="sm"
                              leftIcon={<Edit3 size={12} />}
                              onClick={() => openEdit(rep)}
                            >
                              Edit
                            </Button>
                          )}
                          {canDelete && (
                            <Button
                              variant="danger"
                              size="sm"
                              leftIcon={<Trash2 size={12} />}
                              onClick={() => handleDelete(rep)}
                            >
                              Delete
                            </Button>
                          )}
                        </div>
                      </div>

                      {rep.notes && <p className="text-xs text-slate-400">{rep.notes}</p>}
                      {rep.rejection_reason && (
                        <p className="text-xs text-rose-300">
                          Rejection reason: {rep.rejection_reason}
                        </p>
                      )}
                    </div>
                  )
                })
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {/* Edit Pending Report Modal */}
      {editingReport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
          <div
            className="w-full max-w-md rounded-2xl border p-5 space-y-4"
            style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">Edit Pending Submission</h3>
              <button
                type="button"
                onClick={() => setEditingReport(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {editError && (
              <p className="text-xs text-rose-300 bg-rose-950/30 border border-rose-500/30 rounded p-2">
                {editError}
              </p>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-300 mb-1">Price (BDT)</label>
                <input
                  type="number"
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
                <label className="block text-xs text-slate-300 mb-1">Stock Status</label>
                <select
                  value={editStock}
                  onChange={e => setEditStock(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-sm border"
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

              <div>
                <label className="block text-xs text-slate-300 mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={e => setEditNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg text-xs border"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setEditingReport(null)}>
                Cancel
              </Button>
              <Button size="sm" disabled={editSaving} onClick={handleSaveEdit}>
                {editSaving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Evidence Preview Modal */}
      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          onClick={() => setPreviewUrl(null)}
        >
          <div className="max-w-2xl w-full bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Uploaded Price Evidence</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <img src={previewUrl} alt="Price evidence" className="w-full max-h-[70vh] object-contain rounded-lg" />
          </div>
        </div>
      )}
    </div>
  )
}
