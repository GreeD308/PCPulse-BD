import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Tag, ArrowLeftRight } from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import DemoDisclaimerBanner from '../components/dashboard/DemoDisclaimerBanner'
import DashboardStats from '../components/dashboard/DashboardStats'
import MarketOverviewChart from '../components/dashboard/MarketOverviewChart'
import MarketMoversSection from '../components/dashboard/MarketMoversSection'
import BestDealsSection from '../components/dashboard/BestDealsSection'
import PopularComponentsSection from '../components/dashboard/PopularComponentsSection'
import RecentPriceUpdatesSection from '../components/dashboard/RecentPriceUpdatesSection'
import { fetchDashboardOverview } from '../services/dashboardService'
import { SUMMARY_STATS, RECENTLY_UPDATED_PRICES } from '../data/dashboardData'

export default function Dashboard() {
  const [overview, setOverview] = useState({
    isDemo: true,
    summaryStats: SUMMARY_STATS,
    recentUpdates: RECENTLY_UPDATED_PRICES,
    error: null,
  })

  useEffect(() => {
    let active = true
    fetchDashboardOverview().then(res => {
      if (!active) return
      setOverview(res)
    })
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-6 pb-12 max-w-7xl mx-auto">
      {/* 1. Welcome Heading: "PC Market Overview" */}
      <PageHeader
        title="PC Market Overview"
        subtitle={
          overview.isDemo
            ? 'Bangladesh PC Hardware Price Intelligence & Tracker — simulated market data in Bangladeshi Taka (BDT)'
            : 'Bangladesh PC Hardware Price Intelligence & Tracker — powered by Supabase approved reports'
        }
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Badge variant={overview.isDemo ? 'warning' : 'success'} size="sm">
              {overview.isDemo ? 'Demo Mode' : 'Supabase Live'}
            </Badge>
            <Link to="/price-comparison">
              <Button
                variant="secondary"
                size="sm"
                leftIcon={<ArrowLeftRight size={14} />}
              >
                Compare Prices
              </Button>
            </Link>
            <Link to="/best-deals">
              <Button
                size="sm"
                leftIcon={<Tag size={14} />}
                rightIcon={<ArrowRight size={13} />}
              >
                Explore Deals
              </Button>
            </Link>
          </div>
        }
      />

      {overview.error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300">
          {overview.error}
        </div>
      )}

      {/* Demonstration Data Notice */}
      {overview.isDemo && <DemoDisclaimerBanner />}

      {/* 2. Four Summary Cards */}
      <DashboardStats stats={overview.summaryStats} />

      {/* 3. Large Market Overview Chart (Recharts 6-month historical movements) */}
      <MarketOverviewChart />

      {/* 4. Market Movers Section (Rising / Falling Prices) */}
      <MarketMoversSection />

      {/* 5. Best Deals Section */}
      <BestDealsSection />

      {/* 6. Popular Components Section (CPU, GPU, RAM, SSD, Motherboard) */}
      <PopularComponentsSection />

      {/* 7. Recently Updated Prices List (Shop names & report timestamps) */}
      <RecentPriceUpdatesSection updates={overview.recentUpdates} />
    </div>
  )
}
