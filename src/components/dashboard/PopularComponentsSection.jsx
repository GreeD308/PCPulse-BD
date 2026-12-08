import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Cpu,
  Layers,
  MemoryStick,
  HardDrive,
  CircuitBoard,
  ArrowRight,
  TrendingDown,
  TrendingUp,
  Store,
} from 'lucide-react'
import Card, { CardHeader, CardBody } from '../ui/Card'
import Badge from '../ui/Badge'
import Button from '../ui/Button'
import { formatBDT } from '../../utils/format'

export default function PopularComponentsSection({ categories = [], loading = false }) {
  const [selectedCategory, setSelectedCategory] = useState('CPU')

  const getCategoryIcon = (cat, size = 18) => {
    switch (cat) {
      case 'CPU':
        return <Cpu size={size} className="text-emerald-400" />
      case 'GPU':
        return <Layers size={size} className="text-blue-400" />
      case 'RAM':
        return <MemoryStick size={size} className="text-purple-400" />
      case 'SSD':
        return <HardDrive size={size} className="text-pink-400" />
      case 'Motherboard':
        return <CircuitBoard size={size} className="text-amber-400" />
      default:
        return <Cpu size={size} className="text-blue-400" />
    }
  }

  const activeCategoryData =
    categories.find(c => c.category === selectedCategory) || categories[0] || null

  return (
    <Card className="w-full">
      <CardHeader
        title="Tracked Components by Category"
        subtitle="Live component listings in Supabase across CPU, GPU, RAM, SSD, and Motherboard"
        action={
          <Link to="/products">
            <Button variant="ghost" size="sm" rightIcon={<ArrowRight size={13} />}>
              Explore All Categories
            </Button>
          </Link>
        }
      />

      <CardBody>
        {loading && categories.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400">Loading component categories…</div>
        ) : categories.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-700 rounded-xl">
            No component categories found in Supabase yet.
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2 pb-4 mb-4 border-b border-slate-700/60">
              {categories.map(cat => {
                const isActive = activeCategoryData?.category === cat.category
                return (
                  <button
                    key={cat.category}
                    type="button"
                    onClick={() => setSelectedCategory(cat.category)}
                    className={`p-3 rounded-xl border transition-all text-left flex flex-col gap-1 cursor-pointer ${
                      isActive
                        ? 'border-blue-500 bg-blue-500/10 shadow-sm shadow-blue-500/10'
                        : 'border-slate-700 bg-slate-900/60 hover:bg-slate-800/80 hover:border-slate-600'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="p-1.5 rounded-lg bg-slate-800 border border-slate-700">
                        {getCategoryIcon(cat.category, 16)}
                      </div>
                      <Badge variant={isActive ? 'info' : 'default'} size="sm">
                        {cat.trackedCount} tracked
                      </Badge>
                    </div>
                    <div className="mt-1">
                      <span className={`text-xs font-semibold block ${isActive ? 'text-blue-300' : 'text-slate-200'}`}>
                        {cat.category}
                      </span>
                      <span className="text-[11px] text-slate-400 font-mono">{cat.priceRange}</span>
                    </div>
                  </button>
                )
              })}
            </div>

            {activeCategoryData && (
              <>
                <div className="bg-slate-900/80 rounded-xl p-3.5 mb-4 border border-slate-700/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <div className="p-2 rounded-lg bg-slate-800 border border-slate-700">
                      {getCategoryIcon(activeCategoryData.category, 20)}
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{activeCategoryData.title}</h3>
                      <p className="text-xs text-slate-400">{activeCategoryData.description}</p>
                    </div>
                  </div>
                  <Link to={`/products?category=${encodeURIComponent(activeCategoryData.category)}`}>
                    <Button variant="secondary" size="sm" rightIcon={<ArrowRight size={12} />}>
                      Browse {activeCategoryData.category}
                    </Button>
                  </Link>
                </div>

                {activeCategoryData.topItems.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-400 border border-dashed border-slate-700 rounded-xl">
                    No {activeCategoryData.category} products added yet.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                    {activeCategoryData.topItems.map((item, idx) => (
                      <div
                        key={item.id}
                        className="p-3.5 rounded-xl border border-slate-700/70 bg-slate-900/50 hover:border-slate-500/70 transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-1 mb-2">
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700 font-semibold">
                              #{idx + 1} Tracked
                            </span>
                            {item.benchmark && (
                              <span className="text-[10px] text-blue-300 bg-blue-500/10 border border-blue-500/20 px-2 py-0.5 rounded truncate max-w-[110px]">
                                {item.benchmark}
                              </span>
                            )}
                          </div>

                          <h4 className="text-sm font-semibold text-slate-100 hover:text-blue-300 transition-colors line-clamp-2 min-h-[2.5rem]">
                            {item.model}
                          </h4>
                        </div>

                        <div className="mt-3 pt-3 border-t border-slate-700/50">
                          <div className="flex items-baseline justify-between mb-1.5">
                            <span className="text-base font-bold text-slate-100 font-mono">
                              {item.price > 0 ? formatBDT(item.price) : 'No price yet'}
                            </span>
                            {item.trend !== 0 && (
                              <span
                                className={`text-[11px] font-medium flex items-center gap-0.5 ${
                                  item.trend < 0 ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                {item.trend < 0 ? <TrendingDown size={11} /> : <TrendingUp size={11} />}
                                {item.trend > 0 ? `+${item.trend}` : item.trend}%
                              </span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span className="flex items-center gap-1">
                              <Store size={11} className="text-slate-500" />
                              {item.storesAvailable} shop{item.storesAvailable === 1 ? '' : 's'}
                            </span>
                            <Link
                              to={`/products/${item.id}`}
                              className="text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-0.5"
                            >
                              Details <ArrowRight size={11} />
                            </Link>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </>
        )}
      </CardBody>
    </Card>
  )
}
