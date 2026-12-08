import { useState, useEffect, useMemo } from 'react'
import { Plus, Search, Edit3, Trash2, X, CheckCircle2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { useAuth } from '../../context/authContextDef'
import {
  listAdminProducts,
  listAdminCategories,
  upsertAdminProduct,
  deleteAdminProduct,
} from '../../services/adminPanelService'

const EMPTY_FORM = {
  id: null,
  name: '',
  brand: '',
  model: '',
  category: 'CPU',
  tier: 'Standard',
  specs: '',
  image_url: '',
}

export default function AdminProducts() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [products, setProducts] = useState([])
  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('ALL')
  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)

  const reload = async () => {
    setLoading(true)
    const [pRes, cRes] = await Promise.all([listAdminProducts(), listAdminCategories()])
    setProducts(pRes.data)
    setCategories(cRes.data)
    setError(pRes.error || cRes.error)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    Promise.all([listAdminProducts(), listAdminCategories()]).then(([pRes, cRes]) => {
      if (!active) return
      setProducts(pRes.data)
      setCategories(cRes.data)
      setError(pRes.error || cRes.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter(p => {
      if (categoryFilter !== 'ALL' && p.category !== categoryFilter) return false
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.brand.toLowerCase().includes(q) &&
        !p.model.toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [products, search, categoryFilter])

  const openAdd = () => {
    setForm({ ...EMPTY_FORM, category: categories[0]?.name || 'CPU' })
    setModalOpen(true)
    setError(null)
  }

  const openEdit = prod => {
    setForm({
      id: prod.id,
      slug: prod.slug,
      name: prod.name,
      brand: prod.brand,
      model: prod.model,
      category: prod.category,
      tier: prod.tier || 'Standard',
      specs: prod.specs || '',
      image_url: prod.image_url || prod.imageUrl || '',
      is_active: prod.is_active !== false,
    })
    setModalOpen(true)
    setError(null)
  }

  const handleSave = async e => {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)
    const res = await upsertAdminProduct(form, actor)
    setSaving(false)
    if (res.error) {
      setError(res.error)
    } else {
      setModalOpen(false)
      setMessage(`Product "${res.data.name}" saved.`)
      await reload()
    }
  }

  const handleRestore = async prod => {
    setError(null)
    setMessage(null)
    const res = await upsertAdminProduct(
      { ...prod, image_url: prod.image_url || prod.imageUrl || '', is_active: true },
      actor
    )
    if (res.error) setError(res.error)
    else {
      setMessage(`Restored "${prod.name}".`)
      await reload()
    }
  }

  const handleDelete = async prod => {
    setError(null)
    setMessage(null)
    const res = await deleteAdminProduct(prod.id, actor, undefined, prod.name)
    if (res.error) {
      setError(res.error)
    } else {
      setMessage(
        res.archived
          ? `Archived "${prod.name}" (hidden from the site; ${res.historyCount} historical price records preserved).`
          : `Deleted "${prod.name}".`
      )
      await reload()
    }
  }

  return (
    <div className="space-y-5 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Manage Products"
        subtitle="Add, edit, search, filter, and remove tracked hardware components"
        actions={
          <Button size="sm" leftIcon={<Plus size={14} />} onClick={openAdd}>
            Add Product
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
        <CardBody className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Search products by name, brand, or model…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border outline-none"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
                color: 'var(--color-slate-100)',
              }}
            />
          </div>

          <select
            value={categoryFilter}
            onChange={e => setCategoryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg text-xs border outline-none"
            style={{
              backgroundColor: 'var(--color-navy-900)',
              borderColor: 'var(--color-slate-700)',
              color: 'var(--color-slate-100)',
            }}
          >
            <option value="ALL">All Categories ({products.length})</option>
            {categories.map(c => (
              <option key={c.id} value={c.name}>
                {c.name}
              </option>
            ))}
          </select>
        </CardBody>
      </Card>

      <Card>
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading products…</p>
          ) : filtered.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No products match your filter.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-700 text-slate-400 uppercase tracking-wider">
                    <th className="py-2.5 pr-3">Product</th>
                    <th className="py-2.5 pr-3">Category</th>
                    <th className="py-2.5 pr-3">Current Avg</th>
                    <th className="py-2.5 pr-3">Records</th>
                    <th className="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  {filtered.map(prod => (
                    <tr key={prod.id} className="hover:bg-slate-800/30">
                      <td className="py-3 pr-3">
                        <p className="font-semibold text-slate-100">{prod.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {prod.brand} • {prod.model}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <Badge variant="info" size="sm">
                          {prod.category}
                        </Badge>
                        {prod.is_active === false && (
                          <Badge variant="warning" size="sm" className="ml-1">
                            Archived
                          </Badge>
                        )}
                      </td>
                      <td className="py-3 pr-3 font-mono font-semibold text-slate-200">
                        {prod.avgPrice > 0 ? formatBDT(prod.avgPrice) : '—'}
                      </td>
                      <td className="py-3 pr-3 font-mono text-slate-400">
                        {prod.observationCount} approved ({prod.verifiedRecordCount} verified)
                      </td>
                      <td className="py-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            variant="secondary"
                            size="sm"
                            leftIcon={<Edit3 size={12} />}
                            onClick={() => openEdit(prod)}
                          >
                            Edit
                          </Button>
                          {prod.is_active === false ? (
                            <Button variant="secondary" size="sm" onClick={() => handleRestore(prod)}>
                              Restore
                            </Button>
                          ) : (
                            <Button
                              variant="danger"
                              size="sm"
                              leftIcon={<Trash2 size={12} />}
                              onClick={() => handleDelete(prod)}
                            >
                              Delete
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
                {form.id ? 'Edit Product' : 'Add New Product'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Field
                label="Product Name"
                required
                value={form.name}
                onChange={v => setForm(f => ({ ...f, name: v }))}
                placeholder="e.g. AMD Ryzen 5 7600"
              />
              <Field
                label="Brand"
                required
                value={form.brand}
                onChange={v => setForm(f => ({ ...f, brand: v }))}
                placeholder="e.g. AMD"
              />
              <Field
                label="Model"
                required
                value={form.model}
                onChange={v => setForm(f => ({ ...f, model: v }))}
                placeholder="e.g. Ryzen 5 7600"
              />
              <div>
                <label className="block text-xs text-slate-300 mb-1">Category</label>
                <select
                  value={form.category}
                  onChange={e => setForm(f => ({ ...f, category: e.target.value }))}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                >
                  {categories.map(c => (
                    <option key={c.id} value={c.name}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <Field
                label="Tier / Segment"
                value={form.tier}
                onChange={v => setForm(f => ({ ...f, tier: v }))}
                placeholder="Mid-Range AM5"
              />
              <Field
                label="Image URL (Optional)"
                value={form.image_url}
                onChange={v => setForm(f => ({ ...f, image_url: v }))}
                placeholder="https://..."
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1">Specifications</label>
              <textarea
                rows={2}
                value={form.specs}
                onChange={e => setForm(f => ({ ...f, specs: e.target.value }))}
                placeholder="Socket, memory type, clock speed, warranty details…"
                className="w-full px-3 py-2 rounded-lg text-xs border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Product'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

function Field({ label, value, onChange, placeholder, required = false }) {
  return (
    <div>
      <label className="block text-xs text-slate-300 mb-1">{label}</label>
      <input
        type="text"
        required={required}
        value={value}
        onChange={e => onChange(e.target.value)}
        placeholder={placeholder}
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
