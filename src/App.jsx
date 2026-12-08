import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Link, Navigate } from 'react-router-dom'
import { ThemeProvider } from './context/ThemeContext'
import { AuthProvider } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import AdminLayout from './layouts/AdminLayout'
import AdminGuard from './components/admin/AdminGuard'
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Products = lazy(() => import('./pages/Products'))
const ProductDetail = lazy(() => import('./pages/ProductDetail'))
const PriceComparison = lazy(() => import('./pages/PriceComparison'))
const MarketTrends = lazy(() => import('./pages/MarketTrends'))
const BestDeals = lazy(() => import('./pages/BestDeals'))
const PcBuilder = lazy(() => import('./pages/PcBuilder'))
const PriceAlerts = lazy(() => import('./pages/PriceAlerts'))
const Shops = lazy(() => import('./pages/Shops'))
const SubmitPrice = lazy(() => import('./pages/SubmitPrice'))
const Auth = lazy(() => import('./pages/Auth'))
const Profile = lazy(() => import('./pages/Profile'))

const AdminLogin = lazy(() => import('./pages/admin/AdminLogin'))
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'))
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts'))
const AdminCategories = lazy(() => import('./pages/admin/AdminCategories'))
const AdminShops = lazy(() => import('./pages/admin/AdminShops'))
const AdminUpdatePrices = lazy(() => import('./pages/admin/AdminUpdatePrices'))
const AdminPriceHistory = lazy(() => import('./pages/admin/AdminPriceHistory'))
const AdminDeals = lazy(() => import('./pages/admin/AdminDeals'))
const AdminSubmissions = lazy(() => import('./pages/admin/AdminSubmissions'))
const AdminMarketAnalysis = lazy(() => import('./pages/admin/AdminMarketAnalysis'))
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers'))
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings'))
const AdminAiCollector = lazy(() => import('./pages/admin/AdminAiCollector'))

function RouteLoading() {
  return (
    <div className="min-h-[40vh] flex items-center justify-center text-sm text-slate-400" role="status">
      Loading…
    </div>
  )
}

function NotFoundPage() {
  return (
    <div className="max-w-lg mx-auto my-16 rounded-xl border border-slate-700 bg-slate-900/70 p-8 text-center space-y-3">
      <p className="text-xs font-mono uppercase tracking-wider text-blue-400">404 • Route Not Found</p>
      <h1 className="text-lg font-semibold text-slate-100">Page does not exist</h1>
      <p className="text-xs text-slate-400">
        The requested URL could not be matched to a PCPulse BD view.
      </p>
      <Link
        to="/"
        className="inline-flex items-center px-4 py-2 rounded-lg text-xs font-medium bg-blue-600 hover:bg-blue-500 text-white transition-colors"
      >
        Return to Dashboard
      </Link>
    </div>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<RouteLoading />}>
          <Routes>
            {/* Public User-Facing Application */}
            <Route element={<AppLayout />}>
              <Route path="/" element={<Dashboard />} />
              <Route path="/products" element={<Products />} />
              <Route path="/products/:id" element={<ProductDetail />} />
              <Route path="/shops" element={<Shops />} />
              <Route path="/price-comparison" element={<PriceComparison />} />
              <Route path="/market-trends" element={<MarketTrends />} />
              <Route path="/best-deals" element={<BestDeals />} />
              <Route path="/pc-builder" element={<PcBuilder />} />
              <Route path="/price-alerts" element={<PriceAlerts />} />
              <Route path="/submit-price" element={<SubmitPrice />} />
              <Route path="/auth" element={<Auth />} />
              <Route path="/profile" element={<Profile />} />
            </Route>

            {/* Separate Admin Authentication Route */}
            <Route path="/admin/login" element={<AdminLogin />} />

            {/* Protected Admin Panel Routes */}
            <Route
              path="/admin"
              element={
                <AdminGuard>
                  <AdminLayout />
                </AdminGuard>
              }
            >
              <Route index element={<AdminDashboard />} />
              <Route path="products" element={<AdminProducts />} />
              <Route path="categories" element={<AdminCategories />} />
              <Route path="shops" element={<AdminShops />} />
              <Route path="prices/new" element={<AdminUpdatePrices />} />
              <Route path="prices/history" element={<AdminPriceHistory />} />
              <Route path="deals" element={<AdminDeals />} />
              <Route path="submissions" element={<AdminSubmissions />} />
              <Route path="reviews" element={<Navigate to="/admin/submissions" replace />} />
              <Route path="analysis" element={<AdminMarketAnalysis />} />
              <Route path="users" element={<AdminUsers />} />
              <Route path="ai-collector" element={<AdminAiCollector />} />
              <Route path="settings" element={<AdminSettings />} />
            </Route>

            {/* Fallback */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </Suspense>
        </BrowserRouter>
      </AuthProvider>
    </ThemeProvider>
  )
}
