import { useState, useEffect, useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Store,
  MapPin,
  ShieldCheck,
  Award,
  Search,
  ExternalLink,
  AlertTriangle,
  ArrowRight,
  Package,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import DemoDisclaimerBanner from '../components/dashboard/DemoDisclaimerBanner'
import { fetchShopsDirectory } from '../services/catalogService'

export default function Shops() {
  const [shops, setShops] = useState([])
  const [isDemo, setIsDemo] = useState(true)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    let active = true
    fetchShopsDirectory().then(res => {
      if (!active) return
      setShops(res.shops)
      setIsDemo(res.isDemo)
      setError(res.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return shops
    return shops.filter(
      s =>
        s.name.toLowerCase().includes(q) ||
        s.city.toLowerCase().includes(q) ||
        s.shortName.toLowerCase().includes(q)
    )
  }, [shops, search])

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="Shop Directory"
        subtitle="Tracked Bangladesh PC hardware retailers, approved price report coverage, and verified offer counts"
        actions={
          <div className="flex items-center gap-2">
            <Badge variant={isDemo ? 'warning' : 'success'} size="sm">
              {isDemo ? 'Demo Mode' : 'Supabase Live'}
            </Badge>
            <Link to="/submit-price">
              <Button size="sm" rightIcon={<ArrowRight size={13} />}>
                Report a Price
              </Button>
            </Link>
          </div>
        }
      />

      {isDemo && <DemoDisclaimerBanner />}

      {/* Search bar */}
      <div className="relative max-w-md">
        <Search
          size={14}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none"
        />
        <input
          type="text"
          value={search}
          onChange={e => setSearch(e.target.value)}
          placeholder="Search retailers by name or city…"
          className="w-full pl-9 pr-4 py-2 text-sm rounded-lg border outline-none"
          style={{
            backgroundColor: 'var(--color-navy-800)',
            borderColor: 'var(--color-slate-700)',
            color: 'var(--color-slate-100)',
          }}
        />
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-44 rounded-xl bg-slate-800/70 border border-slate-700" />
          ))}
        </div>
      ) : error ? (
        <Card>
          <CardBody className="py-10 flex items-center justify-center gap-2 text-sm text-rose-300">
            <AlertTriangle size={16} />
            <span>{error}</span>
          </CardBody>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardBody className="py-12 text-center space-y-2">
            <Store size={32} className="mx-auto text-slate-500" />
            <p className="text-sm text-slate-300 font-medium">No retailers found</p>
            <p className="text-xs text-slate-500">
              Try clearing your search query or adding shops in Supabase.
            </p>
          </CardBody>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(shop => (
            <Card key={shop.id} hoverable>
              <CardBody className="space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400">
                      <Store size={18} />
                    </div>
                    <div>
                      <h3 className="text-sm font-semibold text-slate-100">{shop.name}</h3>
                      <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                        <MapPin size={11} />
                        {shop.city}
                      </p>
                    </div>
                  </div>
                  {shop.lowestPriceWins > 0 && (
                    <Badge variant="success" size="sm" className="gap-1">
                      <Award size={11} /> {shop.lowestPriceWins} Lowest
                    </Badge>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div
                    className="rounded-lg border p-2.5"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <span className="text-slate-400 flex items-center gap-1">
                      <Package size={11} /> Tracked Offers
                    </span>
                    <p className="text-base font-bold font-mono text-slate-100 mt-0.5">
                      {shop.trackedProducts}
                    </p>
                  </div>
                  <div
                    className="rounded-lg border p-2.5"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <span className="text-slate-400 flex items-center gap-1">
                      <ShieldCheck size={11} className="text-emerald-400" /> Verified
                    </span>
                    <p className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                      {shop.verifiedCount}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-slate-700/60 text-xs">
                  {shop.websiteUrl ? (
                    <a
                      href={shop.websiteUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-slate-400 hover:text-slate-200 inline-flex items-center gap-1"
                    >
                      Website <ExternalLink size={11} />
                    </a>
                  ) : (
                    <span className="text-slate-500">Dhaka Retailer</span>
                  )}

                  <Link
                    to="/price-comparison"
                    className="text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-1"
                  >
                    Compare Offers <ArrowRight size={12} />
                  </Link>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
