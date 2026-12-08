import { Link, Navigate } from 'react-router-dom'
import { Lock, ArrowLeft } from 'lucide-react'
import { useAuth } from '../../context/authContextDef'
import Card, { CardBody } from '../ui/Card'
import Button from '../ui/Button'

/**
 * Protects all `/admin/*` routes.
 * - While auth resolves: displays loading state.
 * - If authenticated as a standard non-admin user: blocks with 403 Unauthorized screen.
 * - If unauthenticated: redirects to `/admin/login`.
 */
export default function AdminGuard({ children }) {
  const { loading, isAuthenticated, isAdmin, canAccessAdmin, profile } = useAuth()

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center text-sm text-slate-400"
        style={{ backgroundColor: 'var(--color-navy-950)' }}
      >
        Verifying administrator access…
      </div>
    )
  }

  // Signed-in normal user trying to open /admin -> explicit 403 block
  if (isAuthenticated && !isAdmin) {
    return (
      <div
        className="min-h-screen flex items-center justify-center p-4"
        style={{ backgroundColor: 'var(--color-navy-950)' }}
      >
        <Card className="max-w-md w-full">
          <CardBody className="py-10 text-center space-y-3">
            <div className="w-12 h-12 mx-auto rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center text-rose-400">
              <Lock size={22} />
            </div>
            <h1 className="text-base font-semibold text-slate-100">403 — Administrator Access Required</h1>
            <p className="text-xs text-slate-400 leading-relaxed">
              Account <strong>{profile?.email ?? 'current user'}</strong> does not have server-side{' '}
              <code>admin</code> privileges. Access to Admin routes and mutations is restricted by Row Level Security.
            </p>
            <div className="flex justify-center gap-2 pt-2">
              <Link to="/">
                <Button variant="secondary" size="sm" leftIcon={<ArrowLeft size={13} />}>
                  Back to Public Site
                </Button>
              </Link>
              <Link to="/admin/login">
                <Button size="sm">Switch Account</Button>
              </Link>
            </div>
          </CardBody>
        </Card>
      </div>
    )
  }

  if (!canAccessAdmin) {
    return <Navigate to="/admin/login" replace />
  }

  return children
}
