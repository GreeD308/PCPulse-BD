import { useState, useEffect } from 'react'
import { Save, CheckCircle2, AlertTriangle } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/authContextDef'
import {
  getAdminSettings,
  updateAdminSettings,
} from '../../services/adminPanelService'

export default function AdminSettings() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [form, setForm] = useState({
    exceptionalDealThresholdPct: 10,
    minForecastObservations: 5,
    goodBuyDeviationPct: -2.5,
    highPriceDeviationPct: 2.5,
    requireEvidenceForApproval: false,
    siteNotice: '',
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  useEffect(() => {
    let active = true
    getAdminSettings().then(res => {
      if (!active) return
      if (res.data) setForm(res.data)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const handleSave = async e => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)
    const res = await updateAdminSettings(
      {
        ...form,
        exceptionalDealThresholdPct: Number(form.exceptionalDealThresholdPct),
        minForecastObservations: Number(form.minForecastObservations),
        goodBuyDeviationPct: Number(form.goodBuyDeviationPct),
        highPriceDeviationPct: Number(form.highPriceDeviationPct),
      },
      actor
    )
    setSaving(false)
    if (res.error) setError(res.error)
    else setMessage('Configuration saved successfully.')
  }

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <PageHeader
        title="Admin Settings"
        subtitle="Configure market thresholds, forecast minimums, moderation rules, and public notices in Supabase"
      />

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-2.5 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle size={14} /> {error}
        </div>
      )}
      {message && (
        <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-4 py-2.5 text-xs text-emerald-300 flex items-center gap-2">
          <CheckCircle2 size={14} /> {message}
        </div>
      )}

      <Card>
        <CardHeader title="Market & Moderation Thresholds" />
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400">Loading configuration…</p>
          ) : (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <NumField
                  label="Exceptional Deal Threshold (%)"
                  value={form.exceptionalDealThresholdPct}
                  onChange={v => setForm(f => ({ ...f, exceptionalDealThresholdPct: v }))}
                />
                <NumField
                  label="Minimum Observations for Forecast"
                  value={form.minForecastObservations}
                  onChange={v => setForm(f => ({ ...f, minForecastObservations: v }))}
                />
                <NumField
                  label="Good Time to Buy Deviation (%)"
                  step="0.5"
                  value={form.goodBuyDeviationPct}
                  onChange={v => setForm(f => ({ ...f, goodBuyDeviationPct: v }))}
                />
                <NumField
                  label="High Price Deviation (%)"
                  step="0.5"
                  value={form.highPriceDeviationPct}
                  onChange={v => setForm(f => ({ ...f, highPriceDeviationPct: v }))}
                />
              </div>

              <div>
                <label className="block text-xs text-slate-300 mb-1">Public Site Notice</label>
                <input
                  type="text"
                  value={form.siteNotice ?? ''}
                  onChange={e => setForm(f => ({ ...f, siteNotice: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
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
                  checked={Boolean(form.requireEvidenceForApproval)}
                  onChange={e => setForm(f => ({ ...f, requireEvidenceForApproval: e.target.checked }))}
                />
                Require evidence image before approving community submissions
              </label>

              <div className="flex items-center gap-3 pt-2">
                <Button type="submit" disabled={saving} leftIcon={<Save size={14} />}>
                  {saving ? 'Saving…' : 'Save Settings'}
                </Button>
              </div>
            </form>
          )}
        </CardBody>
      </Card>
    </div>
  )
}

function NumField({ label, value, onChange, step = '1' }) {
  return (
    <div>
      <label className="block text-xs text-slate-300 mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={value}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg text-sm border font-mono outline-none"
        style={{
          backgroundColor: 'var(--color-navy-900)',
          borderColor: 'var(--color-slate-700)',
          color: 'var(--color-slate-100)',
        }}
      />
    </div>
  )
}
