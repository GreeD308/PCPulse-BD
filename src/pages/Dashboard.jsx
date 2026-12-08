import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Tag, ArrowLeftRight, AlertTriangle } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Button from '../components/ui/Button'
import DashboardStats from '../components/dashboard/DashboardStats'
import MarketOverviewChart from '../components/dashboard/MarketOverviewChart'
import MarketMoversSection from '../components/dashboard/MarketMoversSection'
import BestDealsSection from '../components/dashboard/BestDealsSection'
import PopularComponentsSection from '../components/dashboard/PopularComponentsSection'
import RecentPriceUpdatesSection from '../components/dashboard/RecentPriceUpdatesSection'
import { fetchDashboardOverview } from '../services/dashboardService'

export default function Dashboard() {
  const [loading, setLoading] = useState(true)
  const [overview, setOverview] = useState({
    summaryStats: [],
    categoryTrends: [],
    chartCategories: [],
    marketMovers: [],
    bestDeals: [],
    popularComponents: [],
    recentUpdates: [],
    error: null,
  })

  useEffect(() => {
    let active = true
    fetchDashboardOverview().then(res => {
      if (!active) return
      setOverview(res)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      <PageHeader
        title="PC Market Overview"
        subtitle="Bangladesh PC Hardware Price Intelligence & Tracker — powered by Supabase approved price reports (BDT)"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link to="/price-comparison">
              <Button variant="secondary" size="sm" leftIcon={<ArrowLeftRight size={14} />}>
                Compare Prices
              </Button>
            </Link>
            <Link to="/best-deals">
              <Button size="sm" leftIcon={<Tag size={14} />} rightIcon={<ArrowRight size={13} />}>
                Explore Deals
              </Button>
            </Link>
          </div>
        }
      />

      {overview.error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          <span>{overview.error}</span>
        </div>
      )}

      <DashboardStats stats={overview.summaryStats} loading={loading} />

      <MarketOverviewChart
        trends={overview.categoryTrends}
        chartCategories={overview.chartCategories}
        loading={loading}
      />

      <MarketMoversSection movers={overview.marketMovers} loading={loading} />

      <BestDealsSection deals={overview.bestDeals} loading={loading} />

      <PopularComponentsSection categories={overview.popularComponents} loading={loading} />

      <RecentPriceUpdatesSection updates={overview.recentUpdates} loading={loading} />
    </div>
  )
}
