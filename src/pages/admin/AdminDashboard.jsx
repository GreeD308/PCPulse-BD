import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import {
  Package,
  Store,
  Database,
  ClipboardCheck,
  Tag,
  AlertCircle,
  PlusCircle,
  Clock,
  ShieldCheck,
  ShieldAlert,
  Activity,
} from 'lucide-react'
import PageHeader from '../../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../../components/ui/Card'
import Badge from '../../components/ui/Badge'
import Button from '../../components/ui/Button'
import { formatBDT } from '../../utils/format'
import { getAdminDashboardOverview } from '../../services/adminPanelService'

export default function AdminDashboard() {
  const [state, setState] = useState({
    loading: true,
    counts: null,
    recentPrices: [],
    recentActivity: [],
    error: null,
  })

  useEffect(() => {
    let active = true
    getAdminDashboardOverview().then(res => {
      if (!active) return
      setState({
        loading: false,
        counts: res.counts,
        recentPrices: res.recentPrices,
        recentActivity: res.recentActivity,
        error: res.error,
      })
    })
    return () => {
      active = false
    }
  }, [])

  const { loading, counts, recentPrices, recentActivity, error } = state

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Admin Overview"
        subtitle="Live Supabase database, catalog, pricing, deals & moderation control center"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Link to="/admin/prices/new">
              <Button size="sm" leftIcon={<PlusCircle size={14} />}>
                Add Price Record
              </Button>
            </Link>
            <Link to="/admin/submissions">
              <Button variant="secondary" size="sm" leftIcon={<ClipboardCheck size={14} />}>
                Review Submissions
              </Button>
            </Link>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-950/25 px-4 py-3 text-xs text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-6 gap-3 animate-pulse">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-24 rounded-xl bg-slate-800/70 border border-slate-700" />
          ))}
        </div>
      ) : counts ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          <StatTile label="Total Products" value={counts.totalProducts} icon={Package} color="#3b82f6" />
          <StatTile label="Total Shops" value={counts.totalShops} icon={Store} color="#10b981" />
          <StatTile label="Price Records" value={counts.totalPriceRecords} icon={Database} color="#8b5cf6" />
          <StatTile label="Pending Reviews" value={counts.pendingSubmissions} icon={ClipboardCheck} color="#f59e0b" />
          <StatTile label="Active Deals" value={counts.activeDeals} icon={Tag} color="#34d399" />
          <StatTile label="Low-History SKUs" value={counts.insufficientDataProducts} icon={AlertCircle} color="#f87171" />
        </div>
      ) : null}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recently Updated Prices */}
        <div className="xl:col-span-7">
          <Card>
            <CardHeader
              title="Recently Updated Prices"
              subtitle="Latest historical price entries (approved and pending)"
              action={
                <Link to="/admin/prices/history" className="text-xs text-blue-400 hover:text-blue-300">
                  View All History →
                </Link>
              }
            />
            <CardBody>
              {recentPrices.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No price records found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-700 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Product</th>
                        <th className="py-2 pr-3 font-medium">Shop</th>
                        <th className="py-2 pr-3 font-medium">Price</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 text-right font-medium">Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {recentPrices.map(row => (
                        <tr key={row.id}>
                          <td className="py-2.5 pr-3 font-medium text-slate-200 max-w-[200px] truncate">
                            {row.productName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-300">{row.shopName}</td>
                          <td className="py-2.5 pr-3 font-mono font-semibold text-blue-300">
                            {formatBDT(row.price)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <div className="flex items-center gap-1">
                              <Badge
                                variant={
                                  row.status === 'approved'
                                    ? 'success'
                                    : row.status === 'rejected'
                                    ? 'danger'
                                    : 'warning'
                                }
                                size="sm"
                              >
                                {row.status}
                              </Badge>
                              {row.verified ? (
                                <ShieldCheck size={12} className="text-emerald-400" title="Verified" />
                              ) : (
                                <ShieldAlert size={12} className="text-amber-400" title="Unverified" />
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 text-right text-slate-400 whitespace-nowrap">
                            {new Date(row.reported_at).toLocaleDateString('en-BD')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Recent Admin Activity */}
        <div className="xl:col-span-5">
          <Card>
            <CardHeader
              title="Recent Admin Activity"
              subtitle="Audit trail of catalog, price, deal, and moderation changes"
            />
            <CardBody className="space-y-2.5">
              {recentActivity.length === 0 ? (
                <p className="text-xs text-slate-400 py-8 text-center">No recent audit logs.</p>
              ) : (
                recentActivity.map(log => (
                  <div
                    key={log.id}
                    className="rounded-lg border p-3 space-y-1 text-xs"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-blue-300 font-semibold">
                        <Activity size={11} />
                        {log.action}
                      </span>
                      <span className="text-[10px] text-slate-500 flex items-center gap-1">
                        <Clock size={10} />
                        {new Date(log.created_at).toLocaleString('en-BD')}
                      </span>
                    </div>
                    <p className="text-slate-200">{log.summary}</p>
                    {log.reason && <p className="text-[11px] text-slate-400">Reason: {log.reason}</p>}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  )
}

function StatTile({ label, value, icon: Icon, color }) {
  return (
    <Card>
      <CardBody className="py-3.5">
        <div className="flex items-center justify-between mb-1">
          <span className="text-[11px] text-slate-400">{label}</span>
          <Icon size={14} style={{ color }} />
        </div>
        <p className="text-2xl font-bold font-mono text-slate-100">{value}</p>
      </CardBody>
    </Card>
  )
}
