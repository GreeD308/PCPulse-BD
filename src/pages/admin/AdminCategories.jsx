import { useState, useEffect } from 'react'
import { Plus, Edit3, Trash2, X, CheckCircle2 } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/authContextDef'
import {
  listAdminCategories,
  upsertAdminCategory,
  deleteAdminCategory,
} from '../../services/adminPanelService'

export default function AdminCategories() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [categories, setCategories] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const [modalOpen, setModalOpen] = useState(false)
  const [form, setForm] = useState({ id: null, name: '', description: '', sort_order: 10, is_active: true })
  const [saving, setSaving] = useState(false)

  const reload = async () => {
    setLoading(true)
    const res = await listAdminCategories()
    setCategories(res.data)
    setError(res.error)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    listAdminCategories().then(res => {
      if (!active) return
      setCategories(res.data)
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
    const res = await upsertAdminCategory(form, actor)
    setSaving(false)
    if (res.error) setError(res.error)
    else {
      setModalOpen(false)
      setMessage(`Saved category "${res.data.name}".`)
      await reload()
    }
  }

  const handleDelete = async cat => {
    setError(null)
    const res = await deleteAdminCategory(cat.id, actor)
    if (res.error) setError(res.error)
    else {
      setMessage(`Deleted category "${cat.name}".`)
      await reload()
    }
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-12">
      <PageHeader
        title="Manage Categories"
        subtitle="Configure hardware component categories and catalog visibility"
        actions={
          <Button
            size="sm"
            leftIcon={<Plus size={14} />}
            onClick={() => {
              setForm({
                id: null,
                name: '',
                description: '',
                sort_order: categories.length + 1,
                is_active: true,
              })
              setModalOpen(true)
            }}
          >
            Add Category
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
            <p className="text-xs text-slate-400 py-8 text-center">Loading categories…</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {categories.map(cat => (
                <div key={cat.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-100">{cat.name}</span>
                      <Badge variant={cat.is_active !== false ? 'success' : 'default'} size="sm">
                        {cat.is_active !== false ? 'Active' : 'Hidden'}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">{cat.description || 'No description'}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="secondary"
                      size="sm"
                      leftIcon={<Edit3 size={12} />}
                      onClick={() => {
                        setForm(cat)
                        setModalOpen(true)
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      leftIcon={<Trash2 size={12} />}
                      onClick={() => handleDelete(cat)}
                    >
                      Delete
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/65">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md rounded-2xl border p-5 space-y-3.5"
            style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-100">
                {form.id ? 'Edit Category' : 'Add Category'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)} className="text-slate-400 cursor-pointer">
                <X size={16} />
              </button>
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Category Name</label>
              <input
                required
                value={form.name}
                onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1">Description</label>
              <input
                value={form.description}
                onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={form.is_active !== false}
                onChange={e => setForm(f => ({ ...f, is_active: e.target.checked }))}
              />
              Visible in public catalog
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setModalOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={saving}>
                {saving ? 'Saving…' : 'Save Category'}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
