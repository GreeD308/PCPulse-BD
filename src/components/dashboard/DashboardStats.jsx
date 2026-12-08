import { Package, TrendingDown, Tag, ShieldCheck, ArrowDownRight, ArrowUpRight } from 'lucide-react'
import Card from '../ui/Card'
import Badge from '../ui/Badge'

export default function DashboardStats({ stats = [], loading = false }) {
  const getIcon = iconName => {
    switch (iconName) {
      case 'Package':
        return <Package size={20} className="text-blue-400" />
      case 'TrendingDown':
        return <TrendingDown size={20} className="text-emerald-400" />
      case 'Tag':
        return <Tag size={20} className="text-amber-400" />
      case 'FileCheck2':
      case 'ShieldCheck':
      default:
        return <ShieldCheck size={20} className="text-purple-400" />
    }
  }

  if (loading && stats.length === 0) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {[1, 2, 3, 4].map(n => (
          <Card key={n} className="p-5 animate-pulse h-36" />
        ))}
      </div>
    )
  }

  if (stats.length === 0) {
    return null
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
      {stats.map(stat => (
        <Card
          key={stat.id}
          id={stat.id}
          hoverable
          className="p-4 sm:p-5 relative overflow-hidden group border-slate-700/80 hover:border-slate-600 transition-all"
        >
          <div className="flex items-center justify-between mb-3">
            <div
              className="flex items-center justify-center w-10 h-10 rounded-xl transition-transform duration-200 group-hover:scale-105"
              style={{ backgroundColor: stat.bgColor }}
            >
              {getIcon(stat.iconName)}
            </div>
            <Badge
              variant={stat.changeType === 'favorable' ? 'success' : stat.changeType === 'increase' ? 'info' : 'warning'}
              size="sm"
              className="flex items-center gap-1 font-medium"
            >
              {stat.changeType === 'favorable' ? (
                <ArrowDownRight size={12} />
              ) : (
                <ArrowUpRight size={12} />
              )}
              {stat.title === 'Average Price Change' ? 'Delta' : 'Live'}
            </Badge>
          </div>

          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 font-mono">
                {stat.value}
              </span>
            </div>
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mt-1">
              {stat.title}
            </h2>
          </div>

          <div className="mt-3 pt-3 border-t border-slate-700/50 flex flex-col gap-0.5">
            <span
              className={`text-xs font-medium flex items-center gap-1 ${
                stat.changeType === 'favorable' ? 'text-emerald-400' : 'text-blue-300'
              }`}
            >
              {stat.change}
            </span>
            <span className="text-[11px] text-slate-500 line-clamp-1">{stat.description}</span>
          </div>
        </Card>
      ))}
    </div>
  )
}
