import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  LogIn,
  UserPlus,
  LogOut,
  ShieldCheck,
  User,
  AlertTriangle,
  CheckCircle2,
  Database,
  ArrowRight,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { useAuth } from '../context/authContextDef'

export default function Auth() {
  const navigate = useNavigate()
  const {
    isDemoMode,
    isAuthenticated,
    user,
    profile,
    isAdmin,
    loading,
    signIn,
    signUp,
    signOut,
  } = useAuth()

  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [successMsg, setSuccessMsg] = useState(null)

  const handleSubmit = async e => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both email and password.')
      return
    }
    if (mode === 'signup' && password.length < 6) {
      setErrorMsg('Password must be at least 6 characters long.')
      return
    }

    setSubmitting(true)
    try {
      if (mode === 'signin') {
        const { error } = await signIn({ email, password })
        if (error) {
          setErrorMsg(error.message)
        } else {
          setSuccessMsg('Signed in successfully.')
          navigate('/')
        }
      } else {
        const { data, error } = await signUp({ email, password, fullName })
        if (error) {
          setErrorMsg(error.message)
        } else if (data?.session) {
          setSuccessMsg('Account created and signed in.')
          navigate('/')
        } else {
          setSuccessMsg(
            'Account created. Please check your email inbox to confirm your address before signing in.'
          )
        }
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    setErrorMsg(null)
    const { error } = await signOut()
    if (error) {
      setErrorMsg(error.message)
    } else {
      setSuccessMsg('You have been signed out.')
    }
  }

  return (
    <div className="space-y-6 max-w-xl mx-auto pb-12">
      <PageHeader
        title="Account & Authentication"
        subtitle="Sign in to submit price reports, upload evidence, and sync personal price alerts"
      />

      {isDemoMode && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-4 flex items-start gap-3">
          <Database size={18} className="text-amber-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-amber-300">Running in Demo Mode (Supabase Not Configured)</p>
            <p>
              To enable live Supabase authentication, create a <code className="text-slate-200">.env.local</code> file
              from <code className="text-slate-200">.env.example</code> with your{' '}
              <code className="text-slate-200">VITE_SUPABASE_URL</code> and{' '}
              <code className="text-slate-200">VITE_SUPABASE_ANON_KEY</code>, then apply{' '}
              <code className="text-slate-200">supabase/migrations/001_initial_schema.sql</code>.
            </p>
            <p className="text-slate-400">
              In Demo Mode, browsing, price alerts, and sample price submission previews continue working locally in your browser.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-slate-400">
            Checking authentication session…
          </CardBody>
        </Card>
      ) : isAuthenticated ? (
        <Card>
          <CardHeader
            title="Signed In Account"
            subtitle="Authenticated via Supabase Auth"
            action={
              <Badge variant={isAdmin ? 'success' : 'info'} size="sm" className="gap-1">
                {isAdmin ? <ShieldCheck size={12} /> : <User size={12} />}
                {isAdmin ? 'Administrator' : 'Standard User'}
              </Badge>
            }
          />
          <CardBody className="space-y-4">
            <div
              className="rounded-lg border p-4 space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--color-navy-900)',
                borderColor: 'var(--color-slate-700)',
              }}
            >
              <div className="flex justify-between">
                <span className="text-slate-400">Name</span>
                <span className="font-medium text-slate-100">
                  {profile?.full_name || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Email</span>
                <span className="font-mono text-slate-200">{user?.email}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Database Role</span>
                <span className="font-mono text-blue-300">{profile?.role ?? 'user'}</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <Link to="/submit-price">
                <Button variant="secondary" size="sm" className="w-full" rightIcon={<ArrowRight size={13} />}>
                  Submit Price Report
                </Button>
              </Link>
              <Link to="/price-alerts">
                <Button variant="secondary" size="sm" className="w-full" rightIcon={<ArrowRight size={13} />}>
                  Manage Price Alerts
                </Button>
              </Link>
              {isAdmin && (
                <Link to="/admin/reviews" className="sm:col-span-2">
                  <Button size="sm" className="w-full" leftIcon={<ShieldCheck size={14} />}>
                    Open Admin Review Queue
                  </Button>
                </Link>
              )}
            </div>

            <div className="pt-3 border-t border-slate-700">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<LogOut size={14} />}
                onClick={handleSignOut}
              >
                Sign Out
              </Button>
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={mode === 'signin' ? 'Sign In to PCPulse BD' : 'Create an Account'}
            subtitle="New accounts receive standard user permissions by default"
          />
          <CardBody className="space-y-4">
            {/* Mode tabs */}
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-slate-900 border border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setMode('signin')
                  setErrorMsg(null)
                }}
                className={`py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'signin'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn size={13} /> Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('signup')
                  setErrorMsg(null)
                }}
                className={`py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                  mode === 'signup'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus size={13} /> Sign Up
              </button>
            </div>

            {errorMsg && (
              <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2.5 text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            {successMsg && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2.5 text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label htmlFor="auth-fullname" className="block text-xs font-medium text-slate-300 mb-1">
                    Full Name
                  </label>
                  <input
                    id="auth-fullname"
                    type="text"
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="e.g. Tariqul Islam"
                    disabled={isDemoMode || submitting}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>
              )}

              <div>
                <label htmlFor="auth-email" className="block text-xs font-medium text-slate-300 mb-1">
                  Email Address
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={isDemoMode || submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              <div>
                <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300 mb-1">
                  Password
                </label>
                <input
                  id="auth-password"
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  disabled={isDemoMode || submitting}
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
                disabled={isDemoMode || submitting}
                className="w-full"
              >
                {submitting
                  ? 'Processing…'
                  : mode === 'signin'
                  ? 'Sign In'
                  : 'Create Account'}
              </Button>
            </form>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
