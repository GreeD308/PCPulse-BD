/**
 * PC Build Calculator – select CPU, GPU, motherboard, RAM, SSD, PSU, case
 * and optional monitor; auto-calculate totals, check budget & basic specs,
 * and compare lowest-cost shop combinations from approved price reports.
 *
 * Prices and stock information come from approved Supabase price reports
 * in Bangladeshi Taka (BDT).
 */

import { useState, useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Cpu,
  Monitor,
  MemoryStick,
  Zap,
  Box,
  Server,
  Layers,
  CircuitBoard,
  Trash2,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  Store,
  Plus,
  X,
  Wallet,
  Sparkles,
  ShieldCheck,
} from 'lucide-react'
import PageHeader from '../components/ui/PageHeader'
import Card, { CardHeader, CardBody } from '../components/ui/Card'
import Badge from '../components/ui/Badge'
import Button from '../components/ui/Button'
import { formatBDT } from '../utils/format'
import { useCatalogData } from '../hooks'
import {
  BUILD_SLOTS,
  calculateBuildTotals,
  evaluateBudget,
  checkBasicCompatibility,
  calculateLowestCostCombination,
} from '../utils/pcBuilderUtils'

const SLOT_ICONS = {
  CPU: Cpu,
  GPU: Layers,
  Motherboard: CircuitBoard,
  RAM: MemoryStick,
  SSD: Zap,
  PSU: Server,
  Case: Box,
  Monitor: Monitor,
}

const BUDGET_PRESETS = [90000, 130000, 180000, 250000]

// Compatible low-cost starter build (product slugs from supabase/seed.sql)
const SAMPLE_STARTER_IDS = {
  CPU: 'cpu-2',         // AMD Ryzen 5 7500F (AM5)
  GPU: 'gpu-2',         // GeForce RTX 4060 8GB
  Motherboard: 'mb-3',  // B650M DDR5 Micro-ATX (AM5)
  RAM: 'ram-3',         // 16GB DDR5 5200-6000MHz
  SSD: 'ssd-2',         // 1TB M.2 PCIe Gen4 NVMe
  PSU: 'psu-2',         // 650W 80+ Bronze / Gold
  Case: 'case-2',       // Mid-Tower Mesh / Panoramic Tempered Glass
}

function SlotRow({ slot, selected, onOpen, onRemove }) {
  const product = selected[slot.key]
  const IconComp = SLOT_ICONS[slot.key] ?? Cpu

  return (
    <div
      className="flex flex-col sm:flex-row sm:items-center gap-3 py-3 px-4 rounded-lg border transition-all duration-150"
      style={{
        backgroundColor: product ? 'var(--color-navy-700)' : 'var(--color-navy-800)',
        borderColor: product ? 'rgba(59, 130, 246, 0.6)' : 'var(--color-slate-700)',
      }}
    >
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ backgroundColor: 'var(--color-navy-900)' }}
        >
          <IconComp size={18} style={{ color: 'var(--color-accent)' }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">{slot.label}</span>
            {slot.optional ? (
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                Optional
              </span>
            ) : (
              <span className="text-[10px] text-blue-400 font-medium">Core</span>
            )}
          </div>

          {product ? (
            <div className="mt-0.5">
              <div className="flex items-center gap-2 flex-wrap">
                <p className="text-sm font-semibold text-slate-100 truncate">{product.name}</p>
                <Link
                  to={`/products/${product.id}`}
                  className="text-xs underline shrink-0 text-blue-400 hover:text-blue-300"
                >
                  Details
                </Link>
              </div>
              <p className="text-[11px] text-slate-400 truncate mt-0.5">{product.specs}</p>
            </div>
          ) : (
            <p className="text-sm text-slate-500 mt-0.5">No {slot.label} selected</p>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-12 sm:pl-0">
        <div className="text-left sm:text-right">
          {product ? (
            <>
              <p className="text-sm font-bold font-mono text-slate-100">
                {formatBDT(product.lowestPrice)}
              </p>
              <p className="text-[10px] font-mono text-slate-400">
                Avg {formatBDT(product.avgPrice)}
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-600">—</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {product ? (
            <>
              <button
                type="button"
                onClick={() => onOpen(slot.key)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600 transition-colors cursor-pointer"
                title={`Replace ${slot.label}`}
              >
                <RefreshCw size={12} /> Replace
              </button>
              <button
                type="button"
                onClick={() => onRemove(slot.key)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-red-950/40 hover:bg-red-900/50 text-red-300 border border-red-500/30 transition-colors cursor-pointer"
                title={`Remove ${slot.label}`}
                aria-label={`Remove ${slot.label}`}
              >
                <Trash2 size={12} /> Remove
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpen(slot.key)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer"
              style={{ backgroundColor: 'var(--color-accent)', color: '#fff' }}
            >
              <Plus size={13} /> Choose
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

function PartPickerModal({ category, selected, productsCatalog, onSelect, onClose }) {
  const [search, setSearch] = useState('')
  const products = useMemo(
    () =>
      productsCatalog.filter(
        p =>
          p.category === category &&
          (search === '' ||
            p.name.toLowerCase().includes(search.toLowerCase()) ||
            p.model.toLowerCase().includes(search.toLowerCase()) ||
            p.specs.toLowerCase().includes(search.toLowerCase()))
      ),
    [category, search, productsCatalog]
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(0,0,0,0.65)' }}
      role="dialog"
      aria-modal="true"
      aria-label={`Choose ${category}`}
    >
      <div
        className="w-full max-w-xl rounded-2xl border shadow-2xl flex flex-col max-h-[80vh]"
        style={{ backgroundColor: 'var(--color-navy-800)', borderColor: 'var(--color-slate-700)' }}
      >
        <div
          className="flex items-center justify-between px-5 py-4 border-b"
          style={{ borderColor: 'var(--color-slate-700)' }}
        >
          <h3 className="text-sm font-semibold text-slate-100">
            {selected[category] ? `Replace ${category}` : `Choose ${category}`}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Close part picker"
          >
            <X size={16} className="text-slate-400" />
          </button>
        </div>

        <div className="px-5 pt-4 pb-3">
          <input
            type="text"
            placeholder={`Search ${category} by model or specs…`}
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full px-3 py-2 rounded-lg text-sm border outline-none"
            style={{
              backgroundColor: 'var(--color-navy-900)',
              borderColor: 'var(--color-slate-700)',
              color: 'var(--color-slate-100)',
            }}
            autoFocus
          />
        </div>

        <div className="overflow-y-auto flex-1 px-5 pb-4 space-y-2">
          {products.length === 0 ? (
            <p className="text-sm text-center py-6 text-slate-500">
              No matching {category} components found
            </p>
          ) : (
            products.map(p => {
              const isSelected = selected[category]?.id === p.id
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onSelect(category, p)
                    onClose()
                  }}
                  className="w-full flex items-center gap-3 p-3 rounded-lg border text-left transition-all duration-150 cursor-pointer hover:border-blue-500/70"
                  style={{
                    backgroundColor: isSelected ? 'var(--color-navy-700)' : 'var(--color-navy-900)',
                    borderColor: isSelected ? 'var(--color-accent)' : 'var(--color-slate-700)',
                  }}
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-100 truncate">{p.name}</p>
                    <p className="text-xs text-slate-400 mt-0.5 truncate">{p.specs}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-semibold font-mono text-blue-400">
                      {formatBDT(p.lowestPrice)}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {p.shopPrices?.length ?? 0} shops • avg {formatBDT(p.avgPrice)}
                    </p>
                  </div>
                  {isSelected && <CheckCircle2 size={16} className="text-blue-400 shrink-0" />}
                </button>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}

export default function PcBuilder() {
  const [searchParams, setSearchParams] = useSearchParams()
  const { products, shops } = useCatalogData()
  const [manualSelected, setManualSelected] = useState({})
  const [budgetInput, setBudgetInput] = useState('140000')
  const [pickerCategory, setPickerCategory] = useState(null)

  const addParam = searchParams.get('add')
  const selected = useMemo(() => {
    if (!addParam || products.length === 0) return manualSelected
    const match = products.find(p => p.id === addParam || p.slug === addParam)
    if (!match || !BUILD_SLOTS.some(s => s.key === match.category)) return manualSelected
    if (manualSelected[match.category]) return manualSelected
    return { ...manualSelected, [match.category]: match }
  }, [addParam, products, manualSelected])

  const totals = useMemo(() => calculateBuildTotals(selected), [selected])
  const budgetStatus = useMemo(
    () => evaluateBudget(totals.totalLowest, budgetInput),
    [totals.totalLowest, budgetInput]
  )
  const compatibility = useMemo(() => checkBasicCompatibility(selected), [selected])
  const lowestCombination = useMemo(
    () => calculateLowestCostCombination(selected, shops),
    [selected, shops]
  )

  const handleSelect = (category, product) => {
    setManualSelected(prev => ({ ...prev, [category]: product }))
    if (addParam) setSearchParams({}, { replace: true })
  }

  const handleRemove = category => {
    const next = { ...selected }
    delete next[category]
    setManualSelected(next)
    if (addParam) setSearchParams({}, { replace: true })
  }

  const handleClearAll = () => {
    setManualSelected({})
    if (addParam) setSearchParams({}, { replace: true })
  }

  const handleLoadStarter = () => {
    const next = {}
    for (const [slotKey, slugOrId] of Object.entries(SAMPLE_STARTER_IDS)) {
      const prod = products.find(p => p.id === slugOrId || p.slug === slugOrId)
      if (prod) next[slotKey] = prod
    }
    setManualSelected(next)
    if (addParam) setSearchParams({}, { replace: true })
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      <PageHeader
        title="PC Build Calculator"
        subtitle="Select components to calculate automatic BDT totals, check budget fit, and run basic spec compatibility rules"
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button
              variant="secondary"
              size="sm"
              leftIcon={<Sparkles size={13} />}
              onClick={handleLoadStarter}
            >
              Load Sample Build
            </Button>
            {totals.selectedCount > 0 && (
              <Button
                variant="danger"
                size="sm"
                leftIcon={<Trash2 size={13} />}
                onClick={handleClearAll}
              >
                Clear All
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* ── Left: Component Selector Slots ── */}
        <div className="xl:col-span-2 space-y-5">
          <Card>
            <CardHeader
              title="Component Selection"
              subtitle={`${totals.selectedCount} of ${totals.totalSlots} slots filled • Monitor is optional`}
            />
            <CardBody className="space-y-2.5">
              {BUILD_SLOTS.map(slot => (
                <SlotRow
                  key={slot.key}
                  slot={slot}
                  selected={selected}
                  onOpen={cat => setPickerCategory(cat)}
                  onRemove={handleRemove}
                />
              ))}
            </CardBody>
          </Card>

          {/* ── Basic Compatibility Check Card ── */}
          <Card
            style={{
              borderColor: compatibility.hasConcerns
                ? 'rgba(245, 158, 11, 0.55)'
                : 'var(--color-slate-700)',
            }}
          >
            <CardHeader
              title="Basic Compatibility Check"
              subtitle="Limited rule-based checks using the listed product specifications"
              action={
                compatibility.hasConcerns ? (
                  <Badge variant="warning" size="sm">
                    {compatibility.concerns.length} Concern{compatibility.concerns.length > 1 ? 's' : ''}
                  </Badge>
                ) : compatibility.checkedRules.length > 0 ? (
                  <Badge variant="success" size="sm">
                    Basic Checks Clear
                  </Badge>
                ) : (
                  <Badge variant="default" size="sm">
                    Waiting for Parts
                  </Badge>
                )
              }
            />
            <CardBody className="space-y-3">
              {compatibility.concerns.length > 0 && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3 space-y-1.5">
                  {compatibility.concerns.map((msg, i) => (
                    <p key={i} className="text-xs text-amber-200 flex items-start gap-2">
                      <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                      <span>{msg}</span>
                    </p>
                  ))}
                </div>
              )}

              {compatibility.checkedRules.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {compatibility.checkedRules.map((item, idx) => (
                    <div
                      key={idx}
                      className="rounded-lg border px-3 py-2.5 flex items-start gap-2"
                      style={{
                        backgroundColor: 'var(--color-navy-900)',
                        borderColor: 'var(--color-slate-700)',
                      }}
                    >
                      {item.status === 'pass' ? (
                        <ShieldCheck size={14} className="text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <AlertTriangle size={14} className="text-amber-400 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-200">{item.rule}</p>
                        <p className="text-[11px] text-slate-400 mt-0.5">{item.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-400">
                  Select a CPU and Motherboard (or RAM, PSU, Case) to run basic spec checks.
                </p>
              )}

              <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-700/60 leading-relaxed">
                <strong>Scope Notice:</strong> {compatibility.disclaimer}
              </p>
            </CardBody>
          </Card>

          {/* ── Estimated Lowest-Cost Combination (only shown when data supports comparison) ── */}
          {lowestCombination.available ? (
            <Card>
              <CardHeader
                title="Estimated Lowest-Cost Shop Combination"
                subtitle="Calculated from approved multi-shop offers across your selected components"
                action={
                  <Badge variant="success" size="sm">
                    {lowestCombination.uniqueShopCount} Retailer{lowestCombination.uniqueShopCount > 1 ? 's' : ''}
                  </Badge>
                }
              />
              <CardBody className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div
                    className="rounded-lg border p-3"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <p className="text-[11px] text-slate-400 uppercase">Multi-Shop Lowest</p>
                    <p className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                      {formatBDT(lowestCombination.multiShopTotal)}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Saves {formatBDT(lowestCombination.savingsVsAverage)} vs. market avg
                    </p>
                  </div>

                  <div
                    className="rounded-lg border p-3"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <p className="text-[11px] text-slate-400 uppercase">Cheapest Single Shop</p>
                    {lowestCombination.cheapestSingleShop ? (
                      <>
                        <p className="text-base font-bold font-mono text-slate-100 mt-0.5">
                          {formatBDT(lowestCombination.cheapestSingleShop.total)}
                        </p>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          All at {lowestCombination.cheapestSingleShop.shopName}
                        </p>
                      </>
                    ) : (
                      <p className="text-xs text-slate-400 mt-1">
                        No single tracked shop lists every selected part
                      </p>
                    )}
                  </div>

                  <div
                    className="rounded-lg border p-3"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                    }}
                  >
                    <p className="text-[11px] text-slate-400 uppercase">Split-Shop Savings</p>
                    <p className="text-base font-bold font-mono text-blue-300 mt-0.5">
                      {lowestCombination.cheapestSingleShop
                        ? formatBDT(lowestCombination.splitVsSingleShopSavings)
                        : '—'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Compared to single-shop bundle
                    </p>
                  </div>
                </div>

                {/* Per-part shop breakdown table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead>
                      <tr className="border-b border-slate-700 text-slate-400">
                        <th className="py-2 pr-3 font-medium">Part</th>
                        <th className="py-2 pr-3 font-medium">Selected Model</th>
                        <th className="py-2 pr-3 font-medium">Lowest Shop</th>
                        <th className="py-2 pr-3 font-medium">Status</th>
                        <th className="py-2 text-right font-medium">Price</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {lowestCombination.breakdown.map(row => (
                        <tr key={row.slotKey}>
                          <td className="py-2 pr-3 text-slate-400">{row.slotLabel}</td>
                          <td className="py-2 pr-3 text-slate-200 font-medium">{row.productName}</td>
                          <td className="py-2 pr-3 text-slate-200">
                            <span className="inline-flex items-center gap-1">
                              <Store size={12} className="text-blue-400" />
                              {row.shopName}
                            </span>
                          </td>
                          <td className="py-2 pr-3">
                            <Badge variant={row.verified ? 'success' : 'warning'} size="sm">
                              {row.verified ? 'Verified' : 'Unverified'}
                            </Badge>
                          </td>
                          <td className="py-2 text-right font-mono font-semibold text-emerald-400">
                            {formatBDT(row.price)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardBody>
            </Card>
          ) : (
            <Card>
              <CardBody className="py-4 text-xs text-slate-400 flex items-center gap-2">
                <Store size={14} className="text-slate-500 shrink-0" />
                <span>{lowestCombination.reason}</span>
              </CardBody>
            </Card>
          )}
        </div>

        {/* ── Right: Automatic Total & Budget Checker ── */}
        <div className="space-y-4">
          <Card>
            <CardHeader
              title="Build Total & Budget"
              subtitle="Updates automatically as you select or change parts"
            />
            <CardBody className="space-y-4">
              {/* Totals */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between py-2 border-b border-slate-700">
                  <span className="text-xs text-slate-400">Components selected</span>
                  <span className="text-sm font-semibold font-mono text-slate-100">
                    {totals.selectedCount} / {totals.totalSlots}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-sm text-slate-300">Estimated Build Total</span>
                  <span className="text-xl font-bold font-mono text-emerald-400">
                    {totals.totalLowest > 0 ? formatBDT(totals.totalLowest) : '৳0'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400">Reference Avg Total</span>
                  <span className="font-mono text-slate-300">
                    {totals.totalAverage > 0 ? formatBDT(totals.totalAverage) : '৳0'}
                  </span>
                </div>
              </div>

              {/* Budget input */}
              <div className="pt-3 border-t border-slate-700 space-y-2.5">
                <label
                  htmlFor="pc-builder-budget"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-300"
                >
                  <Wallet size={13} className="text-blue-400" />
                  Your Budget (BDT)
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-400">
                    ৳
                  </span>
                  <input
                    id="pc-builder-budget"
                    type="number"
                    min="0"
                    step="1000"
                    value={budgetInput}
                    onChange={e => setBudgetInput(e.target.value)}
                    placeholder="Enter target budget…"
                    className="w-full pl-7 pr-3 py-2 text-sm rounded-lg border outline-none font-mono"
                    style={{
                      backgroundColor: 'var(--color-navy-900)',
                      borderColor: 'var(--color-slate-700)',
                      color: 'var(--color-slate-100)',
                    }}
                  />
                </div>

                {/* Preset budget chips */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  {BUDGET_PRESETS.map(preset => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setBudgetInput(String(preset))}
                      className="px-2 py-1 rounded text-[11px] font-mono bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 cursor-pointer"
                    >
                      {formatBDT(preset, true)}
                    </button>
                  ))}
                  {budgetInput !== '' && (
                    <button
                      type="button"
                      onClick={() => setBudgetInput('')}
                      className="px-2 py-1 rounded text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>

                {/* Budget evaluation result */}
                {budgetStatus.hasBudget ? (
                  <div
                    className={`rounded-lg border p-3 space-y-2 ${
                      budgetStatus.withinBudget
                        ? 'border-emerald-500/30 bg-emerald-950/20'
                        : 'border-rose-500/35 bg-rose-950/25'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span
                        className={
                          budgetStatus.withinBudget ? 'text-emerald-300' : 'text-rose-300'
                        }
                      >
                        {budgetStatus.withinBudget ? 'Within Budget' : 'Over Budget'}
                      </span>
                      <span className="font-mono text-slate-200">
                        {budgetStatus.utilizationPct}% used
                      </span>
                    </div>

                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${Math.min(100, budgetStatus.utilizationPct)}%`,
                          backgroundColor: budgetStatus.withinBudget ? '#10b981' : '#ef4444',
                        }}
                      />
                    </div>

                    <p
                      className={`text-xs font-mono ${
                        budgetStatus.withinBudget ? 'text-emerald-300' : 'text-rose-300'
                      }`}
                    >
                      {budgetStatus.withinBudget
                        ? `${formatBDT(budgetStatus.difference)} remaining under ${formatBDT(budgetStatus.budget)}`
                        : `Exceeds budget by ${formatBDT(budgetStatus.difference)}`}
                    </p>
                  </div>
                ) : (
                  <p className="text-xs text-slate-500">
                    Enter a BDT budget above to see whether your build stays within target.
                  </p>
                )}
              </div>

              {/* Missing core parts notice */}
              {totals.missingCore.length > 0 && (
                <div className="rounded-lg border border-amber-500/25 bg-amber-950/20 px-3 py-2.5 text-xs text-amber-200 space-y-1">
                  <p className="font-semibold">Missing Core Components:</p>
                  <p className="text-slate-300">
                    {totals.missingCore.map(s => s.label).join(', ')}
                  </p>
                </div>
              )}

              {/* Selected parts summary list */}
              {totals.selectedCount > 0 && (
                <div className="pt-2 border-t border-slate-700 space-y-1.5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Selected Parts Breakdown
                  </p>
                  {BUILD_SLOTS.map(slot => {
                    const part = selected[slot.key]
                    if (!part) return null
                    return (
                      <div key={slot.key} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-400 truncate">
                          {slot.label}: <span className="text-slate-200">{part.model}</span>
                        </span>
                        <span className="font-mono font-semibold text-slate-200 shrink-0">
                          {formatBDT(part.lowestPrice)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </div>

      {pickerCategory && (
        <PartPickerModal
          category={pickerCategory}
          selected={selected}
          productsCatalog={products}
          onSelect={handleSelect}
          onClose={() => setPickerCategory(null)}
        />
      )}
    </div>
  )
}
