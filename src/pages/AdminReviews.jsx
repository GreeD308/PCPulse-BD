import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Lock,
  Image as ImageIcon,
  Store,
  Clock,
  X,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { formatBDT } from '../utils/format'
import { useAuth } from '../context/authContextDef'
import { fetchReportsForReview, reviewPriceReport } from '../services/adminService'
import { getEvidenceSignedUrl } from '../services/priceReportService'

const FILTER_TABS = ['pending', 'approved', 'rejected', 'all']

export default function AdminReviews() {
  const { isDemoMode, isAuthenticated, isAdmin, user, loading: authLoading } = useAuth()

  const [statusFilter, setStatusFilter] = useState('pending')
  const [reports, setReports] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [actionMessage, setActionMessage] = useState(null)
  const [rejectionReasons, setRejectionReasons] = useState({})
  const [busyId, setBusyId] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)

  const loadQueue = useCallback(async () => {
    if (isDemoMode || !isAdmin) return
    setLoading(true)
    setError(null)
    const res = await fetchReportsForReview(statusFilter)
    setReports(res.data)
    setError(res.error)
    setLoading(false)
  }, [isDemoMode, isAdmin, statusFilter])

  useEffect(() => {
    if (isDemoMode || !isAdmin) return undefined
    let active = true
    fetchReportsForReview(statusFilter).then(res => {
      if (!active) return
      setReports(res.data)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [isDemoMode, isAdmin, statusFilter])

  const handleDecision = async (reportId, decision, verified) => {
    setBusyId(reportId)
    setError(null)
    setActionMessage(null)
    const res = await reviewPriceReport({
      reportId,
      decision,
      verified,
      rejectionReason: rejectionReasons[reportId] ?? '',
      reviewerId: user?.id,
    })
    setBusyId(null)
    if (res.error) {
      setError(res.error)
    } else {
      setActionMessage(
        `Report ${decision === 'approved' ? (verified ? 'approved and verified' : 'approved') : 'rejected'}.`
      )
      await loadQueue()
    }
  }

  const handlePreviewEvidence = async path => {
    const { url, error: err } = await getEvidenceSignedUrl(path)
    if (err) setError(err)
    else if (url) setPreviewUrl(url)
  }

  if (authLoading) {
    return (
      <div className="max-w-5xl mx-auto py-12 text-center text-sm text-slate-400">
        Verifying administrator authorization…
      </div>
    )
  }

  // Strictly block access unless server profile role === 'admin'
  if (isDemoMode || !isAuthenticated || !isAdmin) {
    return (
      <div className="space-y-6 max-w-3xl mx-auto pb-12">
        <PageHeader
          title="Admin Review Queue"
          subtitle="Verify or reject community-submitted price reports"
        />
        <Card>
          <CardBody className="py-12 flex flex-col items-center text-center gap-3">
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-400">
              <Lock size={28} />
            </div>
            <h2 className="text-base font-semibold text-slate-100">
              Administrator Authorization Required
            </h2>
            <p className="text-xs text-slate-400 max-w-md leading-relaxed">
              {isDemoMode
                ? 'Admin review requires a configured Supabase backend and an account with server-side role = "admin" in public.profiles.'
                : !isAuthenticated
                ? 'Please sign in with an administrator account to access the moderation queue.'
                : 'Your signed-in account has standard user privileges. Only database-verified administrators can approve, verify, or reject price reports.'}
            </p>
            <div className="flex items-center gap-2 pt-2">
              {!isAuthenticated && (
                <Link to="/auth">
                  <Button size="sm">Sign In</Button>
                </Link>
              )}
              <Link to="/">
                <Button variant="secondary" size="sm">
                  Return to Dashboard
                </Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Admin Verification Queue"
        subtitle="Inspect submitted evidence and approve, verify, or reject community price reports"
        actions={
          <Badge variant="success" size="sm" className="gap-1">
            <ShieldCheck size={12} /> Verified Admin Session
          </Badge>
        }
      />

      {/* Status Filter Tabs */}
      <div className="flex items-center gap-2 flex-wrap">
        {FILTER_TABS.map(tab => (
          <button
            key={tab}
            type="button"
            onClick={() => {
              setStatusFilter(tab)
              setLoading(true)
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer transition-colors ${
              statusFilter === tab
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {actionMessage && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-4 py-3 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} />
          <span>{actionMessage}</span>
        </div>
      )}

      {loading ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-400">
            Loading moderation queue…
          </CardBody>
        </Card>
      ) : reports.length === 0 ? (
        <Card>
          <CardBody className="py-12 text-center text-sm text-slate-400">
            No {statusFilter === 'all' ? '' : statusFilter} price reports in the queue.
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">
          {reports.map(rep => (
            <Card key={rep.id}>
              <CardBody className="space-y-4">
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant="info" size="sm">
                        {rep.products?.category ?? 'Component'}
                      </Badge>
                      <Badge
                        variant={
                          rep.status === 'approved'
                            ? 'success'
                            : rep.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        size="sm"
                        className="capitalize"
                      >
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
                    <h3 className="text-sm font-semibold text-slate-100">
                      {rep.products?.name ?? rep.product_id}
                    </h3>
                    <p className="text-xs text-slate-400 flex items-center gap-3 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-slate-300">
                        <Store size={12} className="text-blue-400" />
                        {rep.shops?.name ?? rep.shop_id}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock size={12} />
                        {new Date(rep.reported_at).toLocaleString('en-BD')}
                      </span>
                      <span>
                        Submitted by: {rep.submitter?.email ?? 'Unknown'}
                      </span>
                    </p>
                  </div>

                  <div className="text-left md:text-right shrink-0">
                    <p className="text-xl font-bold font-mono text-blue-300">
                      {formatBDT(rep.price)}
                    </p>
                    <p className="text-xs text-slate-400">
                      {rep.stock_status} • {rep.warranty}
                    </p>
                  </div>
                </div>

                {rep.notes && (
                  <p className="text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                    Submitter note: {rep.notes}
                  </p>
                )}

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-700/60">
                  <div className="flex items-center gap-2 flex-wrap">
                    {rep.evidence_path ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<ImageIcon size={13} />}
                        onClick={() => handlePreviewEvidence(rep.evidence_path)}
                      >
                        Inspect Evidence Image
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-500">No evidence image attached</span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <input
                      type="text"
                      placeholder="Optional rejection reason…"
                      value={rejectionReasons[rep.id] ?? ''}
                      onChange={e =>
                        setRejectionReasons(prev => ({ ...prev, [rep.id]: e.target.value }))
                      }
                      className="px-2.5 py-1.5 rounded-lg text-xs border outline-none"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: 'var(--color-slate-700)',
                        color: 'var(--color-slate-100)',
                      }}
                    />

                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        disabled={busyId === rep.id}
                        leftIcon={<ShieldCheck size={13} />}
                        onClick={() => handleDecision(rep.id, 'approved', true)}
                      >
                        Approve & Verify
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={busyId === rep.id}
                        onClick={() => handleDecision(rep.id, 'approved', false)}
                      >
                        Approve Only
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        disabled={busyId === rep.id}
                        leftIcon={<XCircle size={13} />}
                        onClick={() => handleDecision(rep.id, 'rejected', false)}
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {previewUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75"
          onClick={() => setPreviewUrl(null)}
        >
          <div
            className="max-w-2xl w-full bg-slate-900 border border-slate-700 rounded-2xl p-4 space-y-3"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">Submitted Evidence Image</span>
              <button
                type="button"
                onClick={() => setPreviewUrl(null)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <img src={previewUrl} alt="Submitted evidence" className="w-full max-h-[70vh] object-contain rounded-lg" />
          </div>
        </div>
      )}
    </div>
  )
}
