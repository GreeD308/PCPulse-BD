import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  User,
  ShieldCheck,
  Save,
  KeyRound,
  LogOut,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  LogIn,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { useAuth } from '../context/authContextDef'

export default function Profile() {
  const {
    isAuthenticated,
    user,
    profile,
    isAdmin,
    loading,
    updateUserProfile,
    updateUserPassword,
    signOut,
  } = useAuth()

  const [draftName, setDraftName] = useState(null)
  const fullName = draftName !== null ? draftName : (profile?.full_name || '')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [savingProfile, setSavingProfile] = useState(false)
  const [savingPassword, setSavingPassword] = useState(false)
  const [profileMsg, setProfileMsg] = useState(null)
  const [passwordMsg, setPasswordMsg] = useState(null)

  const handleSaveProfile = async e => {
    e.preventDefault()
    setProfileMsg(null)
    setSavingProfile(true)
    try {
      const { error } = await updateUserProfile({ fullName })
      if (error) {
        setProfileMsg({ type: 'error', text: error.message })
      } else {
        setDraftName(null)
        setProfileMsg({ type: 'success', text: 'Profile saved to Supabase.' })
      }
    } finally {
      setSavingProfile(false)
    }
  }

  const handleChangePassword = async e => {
    e.preventDefault()
    setPasswordMsg(null)
    if (newPassword.length < 6) {
      setPasswordMsg({ type: 'error', text: 'Password must be at least 6 characters.' })
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordMsg({ type: 'error', text: 'Passwords do not match.' })
      return
    }
    setSavingPassword(true)
    try {
      const { error } = await updateUserPassword(newPassword)
      if (error) {
        setPasswordMsg({ type: 'error', text: error.message })
      } else {
        setNewPassword('')
        setConfirmPassword('')
        setPasswordMsg({ type: 'success', text: 'Password updated successfully.' })
      }
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto py-12 text-center text-sm text-slate-400">
        Loading your profile…
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <div className="space-y-6 max-w-xl mx-auto pb-12">
        <PageHeader
          title="User Profile"
          subtitle="Manage your PCPulse BD account details and password"
        />
        <Card>
          <CardBody className="py-10 text-center space-y-4">
            <User size={28} className="mx-auto text-slate-500" />
            <p className="text-sm font-medium text-slate-200">You are not signed in</p>
            <p className="text-xs text-slate-400">
              Sign in with your Supabase account to view and update your profile settings.
            </p>
            <Link to="/auth">
              <Button leftIcon={<LogIn size={14} />}>Go to Sign In</Button>
            </Link>
          </CardBody>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-2xl mx-auto pb-12">
      <PageHeader
        title="User Profile"
        subtitle="Update your display name, security credentials, and account shortcuts"
        actions={
          <Badge variant={isAdmin ? 'success' : 'info'} size="md" className="gap-1.5">
            {isAdmin ? <ShieldCheck size={13} /> : <User size={13} />}
            {isAdmin ? 'Administrator' : 'Standard User'}
          </Badge>
        }
      />

      <Card>
        <CardHeader title="Account Information" subtitle="Stored in Supabase public.profiles" />
        <CardBody className="space-y-4">
          {profileMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                profileMsg.type === 'error'
                  ? 'border-rose-500/35 bg-rose-950/25 text-rose-300'
                  : 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300'
              }`}
            >
              {profileMsg.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{profileMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleSaveProfile} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Email Address</label>
                <input
                  type="text"
                  readOnly
                  value={user?.email || ''}
                  className="w-full px-3 py-2 rounded-lg text-sm border opacity-80"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-300)',
                  }}
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">Server Role</label>
                <input
                  type="text"
                  readOnly
                  value={profile?.role ?? 'user'}
                  className="w-full px-3 py-2 rounded-lg text-sm font-mono border opacity-80"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-blue-400)',
                  }}
                />
              </div>
            </div>

            <div>
              <label htmlFor="profile-fullname" className="block text-xs font-medium text-slate-300 mb-1">
                Full Name
              </label>
              <input
                id="profile-fullname"
                type="text"
                value={fullName}
                onChange={e => setDraftName(e.target.value)}
                placeholder="Your full name"
                className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--color-navy-900)',
                  borderColor: 'var(--color-slate-700)',
                  color: 'var(--color-slate-100)',
                }}
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <Button type="submit" size="sm" leftIcon={<Save size={14} />} disabled={savingProfile}>
                {savingProfile ? 'Saving…' : 'Save Profile'}
              </Button>
              <span className="text-[11px] text-slate-500">
                Joined {profile?.created_at ? new Date(profile.created_at).toLocaleDateString('en-GB') : '—'}
              </span>
            </div>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Change Password" subtitle="Update your Supabase Auth password" />
        <CardBody className="space-y-4">
          {passwordMsg && (
            <div
              className={`rounded-lg border px-3 py-2 text-xs flex items-center gap-2 ${
                passwordMsg.type === 'error'
                  ? 'border-rose-500/35 bg-rose-950/25 text-rose-300'
                  : 'border-emerald-500/35 bg-emerald-950/25 text-emerald-300'
              }`}
            >
              {passwordMsg.type === 'error' ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{passwordMsg.text}</span>
            </div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="profile-new-pw" className="block text-xs font-medium text-slate-300 mb-1">
                  New Password
                </label>
                <input
                  id="profile-new-pw"
                  type="password"
                  required
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
              <div>
                <label htmlFor="profile-confirm-pw" className="block text-xs font-medium text-slate-300 mb-1">
                  Confirm Password
                </label>
                <input
                  id="profile-confirm-pw"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={e => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
                  style={{
                    backgroundColor: 'var(--color-navy-900)',
                    borderColor: 'var(--color-slate-700)',
                    color: 'var(--color-slate-100)',
                  }}
                />
              </div>
            </div>
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              leftIcon={<KeyRound size={14} />}
              disabled={savingPassword}
            >
              {savingPassword ? 'Updating…' : 'Update Password'}
            </Button>
          </form>
        </CardBody>
      </Card>

      <Card>
        <CardBody className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <Link to="/submit-price">
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>
                My Submissions
              </Button>
            </Link>
            <Link to="/price-alerts">
              <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={13} />}>
                My Price Alerts
              </Button>
            </Link>
            {isAdmin && (
              <Link to="/admin">
                <Button size="sm" leftIcon={<ShieldCheck size={14} />}>
                  Admin Panel
                </Button>
              </Link>
            )}
          </div>
          <Button variant="danger" size="sm" leftIcon={<LogOut size={14} />} onClick={() => signOut()}>
            Sign Out
          </Button>
        </CardBody>
      </Card>
    </div>
  )
}
