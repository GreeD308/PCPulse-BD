import { BrowserRouter, Routes, Route } from 'react-router-dom'
import { AuthProvider } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import Dashboard from './pages/Dashboard'
import Products from './pages/Products'
import ProductDetail from './pages/ProductDetail'
import PriceComparison from './pages/PriceComparison'
import MarketTrends from './pages/MarketTrends'
import BestDeals from './pages/BestDeals'
import PcBuilder from './pages/PcBuilder'
import PriceAlerts from './pages/PriceAlerts'
import Shops from './pages/Shops'
import SubmitPrice from './pages/SubmitPrice'
import Auth from './pages/Auth'
import AdminReviews from './pages/AdminReviews'

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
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
            <Route path="/admin/reviews" element={<AdminReviews />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
