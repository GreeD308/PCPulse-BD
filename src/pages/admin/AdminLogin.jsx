import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ShieldCheck, Lock, AlertTriangle, ArrowLeft, Database, LogIn, Sun, Moon } from 'lucide-react'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { useAuth } from '../../context/authContextDef'
import { useTheme } from '../../context/themeContextDef'

export default function AdminLogin() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()
  const {
    isSupabaseConfigured,
    supabaseConfigError,
    isAuthenticated,
    profile,
    canAccessAdmin,
    adminSignIn,
    signOut,
  } = useAuth()

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)

  const handleSubmit = async e => {
    e.preventDefault()
    setErrorMsg(null)
    if (!isSupabaseConfigured) {
      setErrorMsg(supabaseConfigError || 'Supabase environment variables are missing.')
      return
    }
    if (!email.trim() || !password) {
      setErrorMsg('Administrator email and password are required.')
      return
    }

    setSubmitting(true)
    try {
      const { error } = await adminSignIn({ email, password })
      if (error) {
        setErrorMsg(error.message)
      } else {
        navigate('/admin')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--color-navy-950)' }}
    >
      <div className="w-full max-w-md space-y-5">
        <div className="flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            <ArrowLeft size={14} /> Back to Public Site
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="p-1.5 rounded-md border border-slate-700 text-slate-300 hover:bg-white/10 cursor-pointer"
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun size={14} /> : <Moon size={14} />}
            </button>
            <Badge variant={isSupabaseConfigured ? 'info' : 'warning'} size="sm">
              {isSupabaseConfigured ? 'Supabase Auth + RLS' : 'DB Config Missing'}
            </Badge>
          </div>
        </div>

        <Card>
          <CardHeader
            title="PCPulse BD — Admin Portal"
            subtitle="Restricted management console for catalog, pricing, deals, and verification"
            action={
              <div className="p-2 rounded-lg bg-blue-500/15 border border-blue-500/30 text-blue-400">
                <ShieldCheck size={18} />
              </div>
            }
          />

          <CardBody className="space-y-4">
            {!isSupabaseConfigured && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-4 flex items-start gap-2.5 text-xs text-rose-200/90 leading-relaxed">
                <Database size={16} className="text-rose-400 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold text-rose-300">Supabase Configuration Required</p>
                  <p className="mt-1 text-slate-300">{supabaseConfigError}</p>
                </div>
              </div>
            )}

            {canAccessAdmin && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3 flex items-center justify-between gap-2 text-xs">
                <span className="text-emerald-300 font-medium">Admin session active</span>
                <Button size="sm" onClick={() => navigate('/admin')}>
                  Open Dashboard
                </Button>
              </div>
            )}

            {isSupabaseConfigured && isAuthenticated && profile?.role !== 'admin' && (
              <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 p-3 space-y-2 text-xs text-rose-300">
                <p className="font-semibold flex items-center gap-1.5">
                  <Lock size={13} /> Standard User Account Signed In
                </p>
                <p>
                  You are currently signed in as <strong>{profile?.email}</strong> with role{' '}
                  <code>{profile?.role ?? 'user'}</code>. Standard accounts cannot open the Admin Panel.
                </p>
                <Button variant="secondary" size="sm" onClick={signOut}>
                  Sign Out Current Account
                </Button>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 p-3 text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label htmlFor="admin-email" className="block text-xs font-medium text-slate-300 mb-1">
                  Administrator Email
                </label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  disabled={!isSupabaseConfigured || submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-xs font-medium text-slate-300 mb-1">
                  Password
                </label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter administrator password"
                  disabled={!isSupabaseConfigured || submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <Button
                type="submit"
                disabled={!isSupabaseConfigured || submitting}
                className="w-full"
                leftIcon={<LogIn size={14} />}
              >
                {submitting ? 'Verifying Admin Role…' : 'Sign In to Admin Panel'}
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    </div>
  )
}
