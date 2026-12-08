import { useState, useEffect } from 'react'
import { ShieldCheck, User, CheckCircle2, AlertTriangle } from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/authContextDef'
import { listAdminUsers, updateAdminUserRole } from '../../services/adminPanelService'

export default function AdminUsers() {
  const { user, profile } = useAuth()
  const actor = { id: user?.id, email: profile?.email }

  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [message, setMessage] = useState(null)

  const reload = async () => {
    setLoading(true)
    const res = await listAdminUsers()
    setUsers(res.data)
    setError(res.error)
    setLoading(false)
  }

  useEffect(() => {
    let active = true
    listAdminUsers().then(res => {
      if (!active) return
      setUsers(res.data)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const handleToggleRole = async target => {
    setError(null)
    setMessage(null)
    const nextRole = target.role === 'admin' ? 'user' : 'admin'
    const res = await updateAdminUserRole({ targetUserId: target.id, nextRole }, actor)
    if (res.error) setError(res.error)
    else {
      setMessage(`Updated ${target.email} role to "${nextRole}".`)
      await reload()
    }
  }

  return (
    <div className="space-y-5 max-w-5xl mx-auto pb-12">
      <PageHeader
        title="Manage Users & Roles"
        subtitle="Role changes are saved in Supabase public.profiles and enforced by PostgreSQL RLS"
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
        <CardBody>
          {loading ? (
            <p className="text-xs text-slate-400 py-8 text-center">Loading users…</p>
          ) : users.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">No user profiles found.</p>
          ) : (
            <div className="divide-y divide-slate-800">
              {users.map(u => {
                const isSelf = actor.id && actor.id === u.id
                return (
                  <div key={u.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          {u.full_name || 'Unnamed User'}
                        </span>
                        <Badge variant={u.role === 'admin' ? 'success' : 'info'} size="sm" className="gap-1">
                          {u.role === 'admin' ? <ShieldCheck size={11} /> : <User size={11} />}
                          {u.role}
                        </Badge>
                        {isSelf && (
                          <Badge variant="default" size="sm">
                            Current Session
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">{u.email}</p>
                    </div>

                    <Button
                      variant={u.role === 'admin' ? 'danger' : 'secondary'}
                      size="sm"
                      disabled={isSelf}
                      onClick={() => handleToggleRole(u)}
                    >
                      {u.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                    </Button>
                  </div>
                )
              })}
            </div>
          )}
        </CardBody>
      </Card>
    </div>
  )
}
