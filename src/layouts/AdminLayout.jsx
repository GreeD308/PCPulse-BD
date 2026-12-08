import { useState, Suspense } from 'react'
import { NavLink, Outlet, Link, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Store,
  PlusCircle,
  History,
  Tag,
  ClipboardCheck,
  LineChart,
  Users,
  Settings,
  Menu,
  X,
  LogOut,
  ExternalLink,
  ShieldCheck,
  Sun,
  Moon,
  Bot,
} from 'lucide-react'
import { useAuth } from '../context/authContextDef'
import { useTheme } from '../context/themeContextDef'

const ADMIN_NAV_ITEMS = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/products', label: 'Manage Products', icon: Package },
  { to: '/admin/categories', label: 'Manage Categories', icon: FolderTree },
  { to: '/admin/shops', label: 'Manage Shops', icon: Store },
  { to: '/admin/prices/new', label: 'Update Prices', icon: PlusCircle },
  { to: '/admin/prices/history', label: 'Price History', icon: History },
  { to: '/admin/deals', label: 'Manage Deals', icon: Tag },
  { to: '/admin/submissions', label: 'User Price Submissions', icon: ClipboardCheck },
  { to: '/admin/analysis', label: 'Market Analysis', icon: LineChart },
  { to: '/admin/ai-collector', label: 'AI Price Collector', icon: Bot },
  { to: '/admin/users', label: 'Manage Users', icon: Users },
  { to: '/admin/settings', label: 'Settings', icon: Settings },
]

export default function AdminLayout() {
  const navigate = useNavigate()
  const { profile, signOut } = useAuth()
  const { isDark, toggleTheme } = useTheme()
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const handleSignOut = async () => {
    await signOut()
    navigate('/admin/login')
  }

  const renderNavLinks = onItemClick => (
    <ul className="space-y-0.5">
      {ADMIN_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
        <li key={to}>
          <NavLink
            to={to}
            end={Boolean(end)}
            onClick={onItemClick}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                isActive ? 'text-blue-300 bg-blue-950/60 border border-blue-500/30' : 'text-slate-300 hover:bg-white/5'
              }`
            }
          >
            <Icon size={15} className="shrink-0" />
            <span>{label}</span>
          </NavLink>
        </li>
      ))}
    </ul>
  )

  return (
    <div className="flex h-screen overflow-hidden" style={{ backgroundColor: 'var(--color-navy-950)' }}>
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Desktop Admin Sidebar */}
      <aside
        className="hidden lg:flex flex-col w-64 shrink-0 border-r"
        style={{ backgroundColor: 'var(--color-navy-900)', borderColor: 'var(--color-slate-700)' }}
      >
        <div className="px-5 py-4 border-b flex items-center gap-2.5" style={{ borderColor: 'var(--color-slate-700)' }}>
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center text-white">
            <ShieldCheck size={16} />
          </div>
          <div>
            <span className="text-sm font-bold text-slate-100 block leading-tight">PCPulse Admin</span>
            <span className="text-[10px] text-slate-400">Management Console</span>
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto py-3 px-3">{renderNavLinks()}</nav>

        <div className="p-3 border-t space-y-1.5" style={{ borderColor: 'var(--color-slate-700)' }}>
          <Link
            to="/"
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/5 transition-colors"
          >
            <span>Public Site</span>
            <ExternalLink size={12} />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Admin Drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 flex flex-col w-64 transform transition-transform duration-200 lg:hidden border-r ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
        style={{ backgroundColor: 'var(--color-navy-900)', borderColor: 'var(--color-slate-700)' }}
      >
        <div className="px-4 py-3 border-b flex items-center justify-between" style={{ borderColor: 'var(--color-slate-700)' }}>
          <span className="text-sm font-bold text-slate-100">PCPulse Admin</span>
          <button type="button" onClick={() => setSidebarOpen(false)} className="text-slate-400 p-1">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 overflow-y-auto py-3 px-3">
          {renderNavLinks(() => setSidebarOpen(false))}
        </nav>
        <div className="p-3 border-t space-y-1.5" style={{ borderColor: 'var(--color-slate-700)' }}>
          <Link
            to="/"
            onClick={() => setSidebarOpen(false)}
            className="flex items-center justify-between px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/5 transition-colors"
          >
            <span>Public Site</span>
            <ExternalLink size={12} />
          </Link>
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <LogOut size={13} /> Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex flex-1 flex-col min-w-0">
        <header
          className="h-14 shrink-0 border-b px-4 sm:px-6 flex items-center justify-between gap-3"
          style={{ backgroundColor: 'var(--color-navy-900)', borderColor: 'var(--color-slate-700)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded text-slate-400 hover:bg-white/10"
              aria-label="Open admin menu"
            >
              <Menu size={19} />
            </button>
            <span className="text-xs font-semibold text-slate-300 truncate">
              {profile?.email ?? 'Administrator'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              id="admin-theme-toggle"
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-md transition-colors hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--color-slate-300)' }}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            >
              {isDark ? <Sun size={16} /> : <Moon size={16} />}
            </button>

            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
              <ShieldCheck size={12} />
              <span className="hidden sm:inline">Supabase Verified Admin</span>
              <span className="sm:hidden">Admin</span>
            </span>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <Suspense fallback={<div className="py-16 text-center text-sm text-slate-400" role="status">Loading…</div>}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  )
}
