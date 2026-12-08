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
  KeyRound,
  Lock,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { useAuth } from '../context/authContextDef'

const MODES = [
  { id: 'signin', label: 'Sign In', icon: LogIn },
  { id: 'signup', label: 'Sign Up', icon: UserPlus },
  { id: 'admin', label: 'Admin Login', icon: ShieldCheck },
  { id: 'reset', label: 'Reset', icon: KeyRound },
]

export default function Auth() {
  const navigate = useNavigate()
  const {
    isSupabaseConfigured,
    supabaseConfigError,
    isAuthenticated,
    user,
    profile,
    isAdmin,
    passwordRecoveryMode,
    loading,
    signIn,
    adminSignIn,
    signUp,
    requestPasswordReset,
    updateUserPassword,
    signOut,
  } = useAuth()

  const [mode, setMode] = useState('signin') // 'signin' | 'signup' | 'admin' | 'reset'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [errorMsg, setErrorMsg] = useState(null)
  const [successMsg, setSuccessMsg] = useState(null)

  const switchMode = nextMode => {
    setMode(nextMode)
    setErrorMsg(null)
    setSuccessMsg(null)
  }

  const handleSubmit = async e => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)

    if (!isSupabaseConfigured) {
      setErrorMsg(supabaseConfigError || 'Supabase environment variables are missing.')
      return
    }

    if (mode === 'reset') {
      if (!email.trim()) {
        setErrorMsg('Please enter your account email address.')
        return
      }
      setSubmitting(true)
      try {
        const { error } = await requestPasswordReset(email)
        if (error) {
          setErrorMsg(error.message)
        } else {
          setSuccessMsg(
            'Password recovery link sent! Check your email inbox and click the reset link to set a new password.'
          )
        }
      } finally {
        setSubmitting(false)
      }
      return
    }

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
      } else if (mode === 'admin') {
        const { error } = await adminSignIn({ email, password })
        if (error) {
          setErrorMsg(error.message)
        } else {
          setSuccessMsg('Administrator verified via Supabase. Opening Admin Panel…')
          navigate('/admin', { replace: true })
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

  const handleRecoverySubmit = async e => {
    e.preventDefault()
    setErrorMsg(null)
    setSuccessMsg(null)
    if (password.length < 6) {
      setErrorMsg('New password must be at least 6 characters long.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMsg('Passwords do not match.')
      return
    }
    setSubmitting(true)
    try {
      const { error } = await updateUserPassword(password)
      if (error) {
        setErrorMsg(error.message)
      } else {
        setPassword('')
        setConfirmPassword('')
        setSuccessMsg('Your password has been updated. You are now signed in.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  const handleSignOut = async () => {
    setErrorMsg(null)
    setSuccessMsg(null)
    const { error } = await signOut()
    if (error) {
      setErrorMsg(error.message)
    } else {
      setSuccessMsg('You have been signed out.')
    }
  }

  const cardTitles = {
    signin: ['Sign In to PCPulse BD', 'Access price submissions, alerts, and saved settings'],
    signup: ['Create an Account', 'New accounts receive standard user permissions by default'],
    admin: ['Administrator Sign In', 'Verified against public.profiles role = "admin" in Supabase'],
    reset: ['Reset Your Password', 'Receive a secure recovery email from Supabase Auth'],
  }

  return (
    <div className="space-y-6 max-w-xl mx-auto pb-12">
      <PageHeader
        title="Account & Authentication"
        subtitle="Sign in with Supabase Auth, register a new user, reset your password, or access Admin Login"
      />

      {!isSupabaseConfigured && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/25 p-4 flex items-start gap-3">
          <Database size={18} className="text-rose-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300 space-y-1.5 leading-relaxed">
            <p className="font-semibold text-rose-300">Supabase Environment Variables Not Configured</p>
            <p>{supabaseConfigError}</p>
            <p className="text-slate-400">
              Set <code className="text-slate-200">VITE_SUPABASE_URL</code> and{' '}
              <code className="text-slate-200">VITE_SUPABASE_ANON_KEY</code> in{' '}
              <code className="text-slate-200">.env.local</code> (or Vercel Environment Variables) and redeploy.
            </p>
          </div>
        </div>
      )}

      {loading ? (
        <Card>
          <CardBody className="py-10 text-center text-sm text-slate-400">
            Checking Supabase authentication session…
          </CardBody>
        </Card>
      ) : passwordRecoveryMode ? (
        <Card>
          <CardHeader
            title="Set New Password"
            subtitle="Complete your Supabase password recovery request"
            action={
              <Badge variant="info" size="sm" className="gap-1">
                <Lock size={12} /> Recovery Session
              </Badge>
            }
          />
          <CardBody className="space-y-4">
            {errorMsg && (
              <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-3 py-2.5 text-xs text-rose-300 flex items-start gap-2">
                <AlertTriangle size={14} className="shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            <form onSubmit={handleRecoverySubmit} className="space-y-3.5">
              <div>
                <label htmlFor="recovery-password" className="block text-xs font-medium text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  id="recovery-password"
                  type="password"
                  required
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  disabled={submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
              <div>
                <label htmlFor="recovery-confirm" className="block text-xs font-medium text-slate-300 mb-1">
                  Confirm New Password
                </label>
                <input
                  id="recovery-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  disabled={submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
              <Button type="submit" disabled={submitting} className="w-full">
                {submitting ? 'Updating Password…' : 'Update Password'}
              </Button>
            </form>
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
            {successMsg && (
              <div className="rounded-lg border border-emerald-500/35 bg-emerald-950/25 px-3 py-2.5 text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 size={14} className="shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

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
              <Link to="/profile">
                <Button variant="secondary" size="sm" className="w-full" rightIcon={<ArrowRight size={13} />}>
                  Edit User Profile
                </Button>
              </Link>
              <Link to="/submit-price">
                <Button variant="secondary" size="sm" className="w-full" rightIcon={<ArrowRight size={13} />}>
                  Submit Price Report
                </Button>
              </Link>
              <Link to="/price-alerts" className="sm:col-span-2">
                <Button variant="secondary" size="sm" className="w-full" rightIcon={<ArrowRight size={13} />}>
                  Manage Price Alerts
                </Button>
              </Link>
              {isAdmin && (
                <Link to="/admin" className="sm:col-span-2">
                  <Button size="sm" className="w-full" leftIcon={<ShieldCheck size={14} />}>
                    Open Admin Panel
                  </Button>
                </Link>
              )}
            </div>

            <div className="pt-3 border-t border-slate-700 flex items-center justify-between gap-3 flex-wrap">
              <Button
                variant="danger"
                size="sm"
                leftIcon={<LogOut size={14} />}
                onClick={handleSignOut}
              >
                Sign Out
              </Button>
              {!isAdmin && (
                <span className="text-[11px] text-slate-500">
                  Admin privileges are assigned exclusively in the Supabase database.
                </span>
              )}
            </div>
          </CardBody>
        </Card>
      ) : (
        <Card>
          <CardHeader
            title={cardTitles[mode][0]}
            subtitle={cardTitles[mode][1]}
          />
          <CardBody className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-lg bg-slate-900 border border-slate-700">
              {MODES.map(tab => {
                const TabIcon = tab.icon
                const active = mode === tab.id
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => switchMode(tab.id)}
                    className={`py-2 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                      active
                        ? tab.id === 'admin'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <TabIcon size={13} /> {tab.label}
                  </button>
                )
              })}
            </div>

            {mode === 'admin' && (
              <div className="rounded-lg border border-blue-500/25 bg-blue-950/20 px-3 py-2.5 text-[11px] text-slate-300 flex items-start gap-2">
                <ShieldCheck size={14} className="text-blue-400 shrink-0 mt-0.5" />
                <span>
                  Admin Login verifies your account against <code className="text-slate-200">public.profiles.role = &apos;admin&apos;</code> in Supabase. Standard accounts cannot enter the Admin Panel.
                </span>
              </div>
            )}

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
                    disabled={!isSupabaseConfigured || submitting}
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
                  {mode === 'admin' ? 'Administrator Email' : 'Email Address'}
                </label>
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  disabled={!isSupabaseConfigured || submitting}
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="auth-password" className="block text-xs font-medium text-slate-300">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="text-[11px] text-blue-400 hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    disabled={!isSupabaseConfigured || submitting}
                    className="w-full px-3 py-2 rounded-lg text-sm border outline-none disabled:opacity-50"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>
              )}

              <Button
                type="submit"
                disabled={!isSupabaseConfigured || submitting}
                className="w-full"
              >
                {submitting
                  ? 'Processing…'
                  : mode === 'signin'
                  ? 'Sign In'
                  : mode === 'signup'
                  ? 'Create Account'
                  : mode === 'admin'
                  ? 'Sign In to Admin Panel'
                  : 'Send Password Recovery Email'}
              </Button>
            </form>
          </CardBody>
        </Card>
      )}
    </div>
  )
}
