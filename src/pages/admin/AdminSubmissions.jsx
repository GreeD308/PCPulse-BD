import { useState, useEffect, useCallback } from 'react'
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Flag,
  Image as ImageIcon,
  Store,
  Clock,
  X,
} from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { useAuth } from '../../context/authContextDef'
import { listUserSubmissions, moderateSubmission } from '../../services/adminPanelService'
import { getEvidenceSignedUrl } from '../../services/priceReportService'

const TABS = ['pending', 'flagged', 'approved', 'rejected', 'all']

export default function AdminSubmissions() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [tab, setTab] = useState('pending')
  const [submissions, setSubmissions] = useState([])
  const [reasons, setReasons] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [previewUrl, setPreviewUrl] = useState(null)

  const reload = useCallback(async () => {
    setLoading(true)
    const res = await listUserSubmissions(tab)
    setSubmissions(res.data)
    setError(res.error)
    setLoading(false)
  }, [tab])

  useEffect(() => {
    let active = true
    listUserSubmissions(tab).then(res => {
      if (!active) return
      setSubmissions(res.data)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [tab])

  const handleModerate = async (rep, decision, verified = false) => {
    setBusyId(rep.id)
    setError(null)
    setMessage(null)
    const res = await moderateSubmission(
      {
        reportId: rep.id,
        decision,
        verified,
        flagged: decision === 'flagged',
        reason: reasons[rep.id] ?? '',
      },
      actor
    )
    setBusyId(null)
    if (res.error) {
      setError(res.error)
    } else {
      setMessage(
        decision === 'approved'
          ? 'Submission approved and added to public market calculations.'
          : `Submission marked ${decision}.`
      )
      await reload()
    }
  }

  const handleEvidence = async path => {
    const { url, error: err } = await getEvidenceSignedUrl(path)
    if (err) setError(err)
    else if (url) setPreviewUrl(url)
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="User Price Submissions"
        subtitle="Inspect community-submitted prices and evidence; approved items automatically enter public calculations"
      />

      <div className="flex gap-2 flex-wrap">
        {TABS.map(t => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t)
              setLoading(true)
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize border cursor-pointer ${
              tab === t
                ? 'bg-blue-600 text-white border-blue-500'
                : 'bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700'
            }`}
          >
            {t}
          </button>
        ))}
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

      {loading ? (
        <p className="text-xs text-slate-400 py-8 text-center">Loading submissions…</p>
      ) : submissions.length === 0 ? (
        <Card>
          <CardBody className="py-12 text-center text-xs text-slate-400">
            No {tab === 'all' ? '' : tab} submissions found.
          </CardBody>
        </Card>
      ) : (
        <div className="space-y-4">
          {submissions.map(rep => (
            <Card key={rep.id}>
              <CardBody className="space-y-3">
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
                      {rep.flagged && (
                        <Badge variant="danger" size="sm" className="gap-1">
                          <Flag size={10} /> Flagged
                        </Badge>
                      )}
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
                      <span>Submitter: {rep.submitter?.email ?? 'Unknown'}</span>
                    </p>
                  </div>

                  <div className="text-left md:text-right">
                    <p className="text-lg font-bold font-mono text-blue-300">{formatBDT(rep.price)}</p>
                    <p className="text-xs text-slate-400">
                      {rep.stock_status} • {rep.warranty}
                    </p>
                  </div>
                </div>

                {rep.notes && (
                  <p className="text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-lg p-2.5">
                    Note: {rep.notes}
                  </p>
                )}

                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pt-2 border-t border-slate-700/60">
                  <div>
                    {rep.evidence_path ? (
                      <Button
                        variant="secondary"
                        size="sm"
                        leftIcon={<ImageIcon size={13} />}
                        onClick={() => handleEvidence(rep.evidence_path)}
                      >
                        Inspect Evidence
                      </Button>
                    ) : (
                      <span className="text-xs text-slate-500">No evidence attached</span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      placeholder="Moderation/flag note…"
                      value={reasons[rep.id] ?? ''}
                      onChange={e => setReasons(prev => ({ ...prev, [rep.id]: e.target.value }))}
                      className="px-2.5 py-1.5 rounded-lg text-xs border outline-none"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: 'var(--color-slate-700)',
                        color: 'var(--color-slate-100)',
                      }}
                    />
                    <Button
                      size="sm"
                      disabled={busyId === rep.id}
                      leftIcon={<ShieldCheck size={12} />}
                      onClick={() => handleModerate(rep, 'approved', true)}
                    >
                      Approve & Verify
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === rep.id}
                      onClick={() => handleModerate(rep, 'approved', false)}
                    >
                      Approve Only
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={busyId === rep.id}
                      leftIcon={<Flag size={12} />}
                      onClick={() => handleModerate(rep, 'flagged', false)}
                    >
                      Flag
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      disabled={busyId === rep.id}
                      leftIcon={<XCircle size={12} />}
                      onClick={() => handleModerate(rep, 'rejected', false)}
                    >
                      Reject
                    </Button>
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
              <button type="button" onClick={() => setPreviewUrl(null)} className="text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <img src={previewUrl} alt="Evidence" className="w-full max-h-[70vh] object-contain rounded-lg" />
          </div>
        </div>
      )}
    </div>
  )
}
