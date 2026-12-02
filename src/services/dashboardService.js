/**
 * Dashboard Summary & Activity Feed Service.
 * Computes live approved metrics when Supabase is connected; falls back to
 * static demonstration data in Demo Mode without fabricating live shop data.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { fetchCatalogData } from './catalogService.js'
import {
  SUMMARY_STATS,
  RECENTLY_UPDATED_PRICES,
} from '../data/dashboardData.js'

export async function fetchDashboardOverview(client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return {
      isDemo: true,
      summaryStats: SUMMARY_STATS,
      recentUpdates: RECENTLY_UPDATED_PRICES,
      error: null,
    }
  }

  try {
    const { products, shops, error: catalogError } = await fetchCatalogData(client)
    if (catalogError) throw new Error(catalogError)

    const { data: recentRows, error: recentError } = await client
      .from('price_reports')
      .select('id, price, reported_at, verified, stock_status, products(name, category), shops(name)')
      .eq('status', 'approved')
      .order('reported_at', { ascending: false })
      .limit(12)

    if (recentError) throw recentError

    const shopCount = shops.length
    const totalApprovedOffers = products.reduce(
      (sum, p) => sum + (p.shopPrices?.length ?? 0),
      0
    )

    // Compute average 30d price change across products with data
    const withChange = products.filter(p => p.observationCount >= 2)
    const avgChange =
      withChange.length > 0
        ? (withChange.reduce((sum, p) => sum + p.change30d, 0) / withChange.length).toFixed(1)
        : '0.0'

    // Count items where lowest offer is >=10% below avg
    const dealsCount = products.filter(
      p => p.avgPrice > 0 && ((p.avgPrice - p.lowestPrice) / p.avgPrice) * 100 >= 10
    ).length

    const summaryStats = [
      {
        id: 'stat-tracked-products',
        title: 'Tracked Products',
        value: String(products.length),
        change: `Across ${shopCount} active shops`,
        changeType: 'increase',
        description: 'Approved products in Supabase catalog',
        iconName: 'Package',
        accentColor: '#3b82f6',
        bgColor: 'rgba(59, 130, 246, 0.12)',
      },
      {
        id: 'stat-avg-price-change',
        title: 'Average Price Change',
        value: `${Number(avgChange) > 0 ? '+' : ''}${avgChange}%`,
        change: 'Across tracked history',
        changeType: Number(avgChange) <= 0 ? 'favorable' : 'neutral',
        description: `Calculated from ${withChange.length} tracked components`,
        iconName: 'TrendingDown',
        accentColor: '#10b981',
        bgColor: 'rgba(16, 185, 129, 0.12)',
      },
      {
        id: 'stat-active-deals',
        title: 'Exceptional Deals',
        value: String(dealsCount),
        change: '≥10% below market average',
        changeType: 'neutral',
        description: 'Based on approved shop price reports',
        iconName: 'Tag',
        accentColor: '#f59e0b',
        bgColor: 'rgba(245, 158, 11, 0.12)',
      },
      {
        id: 'stat-price-reports',
        title: 'Approved Shop Offers',
        value: String(totalApprovedOffers),
        change: `${(recentRows ?? []).filter(r => r.verified).length} verified in recent feed`,
        changeType: 'increase',
        description: 'Latest approved prices per retailer',
        iconName: 'FileCheck2',
        accentColor: '#8b5cf6',
        bgColor: 'rgba(139, 92, 246, 0.12)',
      },
    ]

    const recentUpdates = (recentRows ?? []).map(r => ({
      id: r.id,
      productName: r.products?.name ?? 'Unknown Product',
      category: r.products?.category ?? 'Other',
      shop: r.shops?.name ?? 'Unknown Shop',
      currentPrice: r.price,
      previousPrice: r.price,
      delta: 0,
      timestamp: new Date(r.reported_at).toLocaleDateString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
      source: r.verified ? 'Verified Community/Store Report' : 'Approved Community Report',
      verified: r.verified === true,
    }))

    return {
      isDemo: false,
      summaryStats,
      recentUpdates,
      error: null,
    }
  } catch (err) {
    return {
      isDemo: false,
      summaryStats: [],
      recentUpdates: [],
      error: err?.message || 'Failed to load dashboard overview.',
    }
  }
}
