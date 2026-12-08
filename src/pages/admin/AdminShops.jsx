import { useState, useEffect } from 'react'
import { Plus, Edit3, Trash2, ShieldCheck, ShieldAlert, X, CheckCircle2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/authContextDef'
import { listAdminShops, upsertAdminShop, deleteAdminShop } from '../../services/adminPanelService'

const EMPTY_SHOP = {
  id: null,
  name: '',
  short_name: '',
  city: 'Dhaka',
  address: '',
  contact: '',
  website_url: '',
  verified: false,
}

export default function AdminShops() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [shops, setShops] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_SHOP)
  const [saving, setSaving] = useState(false)

  const reload = async () => {
    setLoading(true)
    const res = await listAdminShops()
    setShops(res.data)
    setError(res.error)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    listAdminShops().then(res => {
      if (!active) return
      setShops(res.data)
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
    const res = await upsertAdminShop(form, actor)
    setSaving(false)
    if (res.error) setError(res.error)
    else {
      setModalOpen(false)
      setMessage(`Saved shop "${res.data.name}".`)
      await reload()
    }
  }

  const handleDelete = async shop => {
    setError(null)
    const res = await deleteAdminShop(shop.id, actor, undefined, shop.name)
    if (res.error) setError(res.error)
    else {
      setMessage(
        res.archived
          ? `Archived shop "${shop.name}" (hidden from the site; ${res.historyCount} historical price records preserved).`
          : `Removed shop "${shop.name}".`
      )
      await reload()
    }
  }

  return (
    <div className="space-y-5 max-w-6xl mx-auto pb-12">
      <PageHeader
        title="Manage Shops"
        subtitle="Add, edit, verify, or remove tracked PC hardware retailers"
        actions={
          <Button
            size="sm"
            leftIcon={<Plus size={14} />}
            onClick={() => {
              setForm(EMPTY_SHOP)
              setModalOpen(true)
            }}
          >
            Add Shop
          </Button>
        }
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

      <Card>
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading shops…</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 pr-3">Shop</th>
                    <th className="py-2.5 pr-3">Location / Address</th>
                    <th className="py-2.5 pr-3">Contact & Website</th>
                    <th className="py-2.5 pr-3">Verification</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {shops.map(shop => (
                    <tr key={shop.id}>
                      <td className="py-3 pr-3 font-semibold text-slate-100">{shop.name}</td>
                      <td className="py-3 pr-3 text-slate-300">
                        {shop.city}
                        {shop.address ? ` • ${shop.address}` : ''}
                      </td>
                      <td className="py-3 pr-3 text-slate-400">
                        {shop.contact || '—'}
                        {shop.website_url ? ` • ${shop.website_url}` : ''}
                      </td>
                      <td className="py-3 pr-3">
                        {shop.verified ? (
                          <Badge variant="success" size="sm" className="gap-1">
                            <ShieldCheck size={11} /> Verified Shop
                          </Badge>
                        ) : (
                          <Badge variant="warning" size="sm" className="gap-1">
                            <ShieldAlert size={11} /> Unverified
                          </Badge>
                        )}
                        {shop.is_active === false && (
                          <Badge variant="danger" size="sm" className="ml-1">
                            Archived
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Edit3 size={12} />}
                            onClick={() => {
                              setForm({
                                ...EMPTY_SHOP,
                                ...shop,
                                short_name: shop.short_name || shop.shortName || shop.name,
                              })
                              setModalOpen(true)
                            }}
                          >
                            Edit
                          </Button>
                          {shop.is_active === false ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={async () => {
                                setError(null)
                                const res = await upsertAdminShop({ ...shop, is_active: true }, actor)
                                if (res.error) setError(res.error)
                                else {
                                  setMessage(`Restored shop "${shop.name}".`)
                                  await reload()
                                }
                              }}
                            >
                              Restore
                            </Button>
                          ) : (
                            <Button
                              variant="danger"
                              size="sm"
                              leftIcon={<Trash2 size={12} />}
                              onClick={() => handleDelete(shop)}
                            >
                              Remove
                            </Button>
                          )}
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

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
          <form
            onSubmit={handleSave}
            className="w-full max-w-lg rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                {form.id ? 'Edit Shop' : 'Add Retailer Shop'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <InputField label="Shop Name" required value={form.name} onChange={v => setForm(f => ({ ...f, name: v }))} />
              <InputField label="Short Name" value={form.short_name} onChange={v => setForm(f => ({ ...f, short_name: v }))} />
              <InputField label="Location / City" value={form.city} onChange={v => setForm(f => ({ ...f, city: v }))} />
              <InputField label="Contact Phone/Email" value={form.contact} onChange={v => setForm(f => ({ ...f, contact: v }))} />
              <InputField label="Branch Address" value={form.address} onChange={v => setForm(f => ({ ...f, address: v }))} />
              <InputField label="Website URL" value={form.website_url} onChange={v => setForm(f => ({ ...f, website_url: v }))} />
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-200">
              <input
                type="checkbox"
                checked={Boolean(form.verified)}
                onChange={e => setForm(f => ({ ...f, verified: e.target.checked }))}
              />
              Mark retailer as Verified Shop
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Shop'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function InputField({ label, value, onChange, required = false }) {
  return (
    <div>
      <label className="block text-xs text-slate-300 mb-1">{label}</label>
      <input
        type="text"
        required={required}
        value={value ?? ''}
        onChange={e => onChange(e.target.value)}
        className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
        style={{
          backgroundColor: 'var(--color-navy-900)',
          borderColor: 'var(--color-slate-700)',
          color: 'var(--color-slate-100)',
        }}
      />
    </div>
  )
}
