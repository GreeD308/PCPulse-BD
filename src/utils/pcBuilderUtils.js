/**
 * Reusable PC Build Calculator utilities: totals, budget evaluation,
 * basic spec-based compatibility checks, and multi-shop lowest-cost comparison.
 *
 * NOTE: Compatibility checks rely strictly on simple keywords available in
 * sample product specifications (socket, DDR generation, form factor, PSU wattage).
 * They do NOT verify physical clearances, BIOS versions, or memory QVL lists.
 */

export const BUILD_SLOTS = [
  { key: 'CPU', label: 'CPU', required: true, optional: false },
  { key: 'GPU', label: 'GPU', required: true, optional: false },
  { key: 'Motherboard', label: 'Motherboard', required: true, optional: false },
  { key: 'RAM', label: 'RAM', required: true, optional: false },
  { key: 'SSD', label: 'SSD', required: true, optional: false },
  { key: 'PSU', label: 'PSU', required: true, optional: false },
  { key: 'Case', label: 'Case', required: true, optional: false },
  { key: 'Monitor', label: 'Monitor', required: false, optional: true },
]

function extractText(product) {
  return `${product?.name ?? ''} ${product?.model ?? ''} ${product?.specs ?? ''}`.toLowerCase()
}

function getLowestOfferForProduct(product) {
  if (!product) return null
  if (Array.isArray(product.shopPrices) && product.shopPrices.length > 0) {
    return [...product.shopPrices].sort((a, b) => a.price - b.price)[0]
  }
  if (Number.isFinite(product.lowestPrice)) {
    return { shopId: null, price: product.lowestPrice, verified: false, reportDate: null }
  }
  return null
}

/**
 * Calculate automatic totals across all selected parts.
 *
 * @param {Record<string, object>} selectedMap
 */
export function calculateBuildTotals(selectedMap = {}) {
  const entries = Object.entries(selectedMap).filter(([, product]) => Boolean(product))
  let totalLowest = 0
  let totalAverage = 0

  for (const [, product] of entries) {
    const offer = getLowestOfferForProduct(product)
    totalLowest += offer?.price ?? product.lowestPrice ?? 0
    totalAverage += product.avgPrice ?? offer?.price ?? 0
  }

  const coreRequiredSlots = BUILD_SLOTS.filter(s => !s.optional)
  const missingCore = coreRequiredSlots.filter(s => !selectedMap[s.key])

  return {
    selectedCount: entries.length,
    totalSlots: BUILD_SLOTS.length,
    totalLowest,
    totalAverage,
    savingsVsAverage: Math.max(0, totalAverage - totalLowest),
    missingCore,
  }
}

/**
 * Evaluate whether the current build total fits within a user-specified BDT budget.
 *
 * @param {number} totalCost
 * @param {string|number} rawBudget
 */
export function evaluateBudget(totalCost, rawBudget) {
  const numericBudget = Number(rawBudget)
  if (rawBudget === '' || rawBudget == null || !Number.isFinite(numericBudget) || numericBudget <= 0) {
    return {
      hasBudget: false,
      budget: null,
      withinBudget: null,
      difference: 0,
      utilizationPct: 0,
    }
  }

  const withinBudget = totalCost <= numericBudget
  const difference = Math.abs(numericBudget - totalCost)
  const utilizationPct = Math.round((totalCost / numericBudget) * 100)

  return {
    hasBudget: true,
    budget: numericBudget,
    withinBudget,
    difference,
    utilizationPct,
  }
}

/**
 * Detect supported sockets from CPU or Motherboard text when present.
 * Returns an array of socket tokens (e.g. ['AM5'] or ['LGA1851', 'AM5']).
 */
function detectSockets(product) {
  const t = extractText(product)
  const sockets = []
  if (t.includes('am5') || t.includes('b650') || t.includes('x670') || t.includes('x870') || t.includes('ryzen 5 7500') || t.includes('ryzen 7 7700') || t.includes('7800x3d')) {
    sockets.push('AM5')
  }
  if (t.includes('am4') || t.includes('a520') || t.includes('b450') || t.includes('b550') || t.includes('5600')) {
    sockets.push('AM4')
  }
  if (t.includes('lga1700') || t.includes('b760') || t.includes('z790') || t.includes('12400') || t.includes('14400') || t.includes('14700') || t.includes('12700')) {
    sockets.push('LGA1700')
  }
  if (t.includes('lga1851') || t.includes('z890') || t.includes('core ultra')) {
    sockets.push('LGA1851')
  }
  return sockets
}

/**
 * Detect supported DDR generations from RAM or Motherboard text when present.
 */
function detectDdrTypes(product) {
  const t = extractText(product)
  const types = []
  if (t.includes('ddr5')) types.push('DDR5')
  if (t.includes('ddr4')) types.push('DDR4')
  return types
}

/**
 * Detect Motherboard form factor or Case maximum supported form factor.
 */
function detectFormFactor(product) {
  const t = extractText(product)
  if (t.includes('micro-atx') || t.includes('matx')) return 'Micro-ATX'
  if (t.includes('mini-itx') || t.includes('itx')) return 'Mini-ITX'
  if (t.includes('atx')) return 'ATX'
  return null
}

/**
 * Extract PSU wattage from specs/name if explicitly specified.
 */
function detectPsuWattage(psu) {
  const match = extractText(psu).match(/(\d{3,4})\s*w\b/i)
  return match ? Number(match[1]) : null
}

/**
 * Run basic rule-based compatibility checks using available sample specifications.
 * Never claims full physical/BIOS/QVL compatibility verification.
 *
 * @param {Record<string, object>} selectedMap
 */
export function checkBasicCompatibility(selectedMap = {}) {
  const cpu = selectedMap.CPU
  const gpu = selectedMap.GPU
  const mb = selectedMap.Motherboard
  const ram = selectedMap.RAM
  const psu = selectedMap.PSU
  const pcCase = selectedMap.Case

  const concerns = []
  const checkedRules = []

  // 1. CPU <-> Motherboard socket
  if (cpu && mb) {
    const cpuSockets = detectSockets(cpu)
    const mbSockets = detectSockets(mb)
    if (cpuSockets.length > 0 && mbSockets.length > 0) {
      const overlap = cpuSockets.filter(s => mbSockets.includes(s))
      if (overlap.length === 0) {
        const msg = `Socket mismatch: ${cpu.model} (${cpuSockets.join('/')}) does not match ${mb.model} (${mbSockets.join('/')}).`
        concerns.push(msg)
        checkedRules.push({ rule: 'CPU & Motherboard Socket', status: 'concern', detail: msg })
      } else {
        checkedRules.push({
          rule: 'CPU & Motherboard Socket',
          status: 'pass',
          detail: `Both support ${overlap.join(' / ')}.`,
        })
      }
    } else {
      checkedRules.push({
        rule: 'CPU & Motherboard Socket',
        status: 'unverified',
        detail: 'Socket metadata incomplete in sample specs.',
      })
    }
  }

  // 2. RAM <-> Motherboard DDR generation
  if (ram && mb) {
    const ramTypes = detectDdrTypes(ram)
    const mbTypes = detectDdrTypes(mb)
    if (ramTypes.length > 0 && mbTypes.length > 0) {
      const overlap = ramTypes.filter(d => mbTypes.includes(d))
      if (overlap.length === 0) {
        const msg = `Memory type mismatch: ${ram.model} (${ramTypes.join('/')}) vs. ${mb.model} (${mbTypes.join('/')}).`
        concerns.push(msg)
        checkedRules.push({ rule: 'RAM & Motherboard Type', status: 'concern', detail: msg })
      } else {
        checkedRules.push({
          rule: 'RAM & Motherboard Type',
          status: 'pass',
          detail: `Both support ${overlap.join(' / ')}.`,
        })
      }
    }
  }

  // 3. Motherboard <-> Case form factor (basic ATX / Micro-ATX fit)
  if (mb && pcCase) {
    const mbForm = detectFormFactor(mb) ?? (extractText(mb).includes('b650') ? 'ATX' : null)
    const caseForm = detectFormFactor(pcCase)
    if (mbForm && caseForm) {
      const incompatible =
        (caseForm === 'Mini-ITX' && mbForm !== 'Mini-ITX') ||
        (caseForm === 'Micro-ATX' && mbForm === 'ATX')
      if (incompatible) {
        const msg = `Form factor concern: ${mbForm} motherboard may not fit a ${caseForm}-only case.`
        concerns.push(msg)
        checkedRules.push({ rule: 'Case Form Factor', status: 'concern', detail: msg })
      } else {
        checkedRules.push({
          rule: 'Case Form Factor',
          status: 'pass',
          detail: `${caseForm} case fits ${mbForm} board (physical GPU/cooler clearance not checked).`,
        })
      }
    }
  }

  // 4. Basic PSU wattage sanity check when PSU wattage is present
  if (psu) {
    const watts = detectPsuWattage(psu)
    if (watts != null) {
      const highDrawGpu = gpu && /4070|4080|4090|7800|7900/i.test(extractText(gpu))
      if (highDrawGpu && watts < 650) {
        const msg = `PSU capacity concern: ${watts}W may be tight for ${gpu.model}; ≥650W–750W is typically recommended.`
        concerns.push(msg)
        checkedRules.push({ rule: 'Basic PSU Wattage', status: 'concern', detail: msg })
      } else {
        checkedRules.push({
          rule: 'Basic PSU Wattage',
          status: 'pass',
          detail: `${watts}W reported in sample specs.`,
        })
      }
    }
  }

  return {
    hasConcerns: concerns.length > 0,
    concerns,
    checkedRules,
    disclaimer:
      'Basic rule checks only evaluate socket (AM5/LGA1700), DDR generation, basic form factor, and PSU wattage from sample text. Full hardware compatibility (GPU length, CPU cooler height, RAM QVL, BIOS revision) is NOT verified.',
  }
}

/**
 * Calculate the estimated lowest-cost shop combination for the currently
 * selected parts ONLY if all selected parts include comparable multi-shop pricing.
 *
 * @param {Record<string, object>} selectedMap
 * @param {Array} shops
 */
export function calculateLowestCostCombination(selectedMap = {}, shops = []) {
  const selectedEntries = BUILD_SLOTS.filter(slot => Boolean(selectedMap[slot.key])).map(slot => ({
    slotKey: slot.key,
    slotLabel: slot.label,
    product: selectedMap[slot.key],
  }))

  if (selectedEntries.length === 0) {
    return {
      available: false,
      reason: 'Select at least one component to compare multi-shop pricing.',
    }
  }

  const allSupportComparison = selectedEntries.every(
    ({ product }) => Array.isArray(product.shopPrices) && product.shopPrices.length >= 2
  )

  if (!allSupportComparison) {
    return {
      available: false,
      reason: 'Available sample data does not include multi-shop quotes for every selected part.',
    }
  }

  const shopNameMap = new Map(shops.map(s => [s.id, s.name]))
  let multiShopTotal = 0
  let averageTotal = 0

  const breakdown = selectedEntries.map(({ slotKey, slotLabel, product }) => {
    const sorted = [...product.shopPrices].sort((a, b) => a.price - b.price)
    const best = sorted[0]
    multiShopTotal += best.price
    averageTotal += product.avgPrice ?? best.price

    return {
      slotKey,
      slotLabel,
      productName: product.model,
      shopId: best.shopId,
      shopName: shopNameMap.get(best.shopId) ?? best.shopId,
      price: best.price,
      verified: best.verified === true,
      reportDate: best.reportDate ?? 'Not specified',
    }
  })

  // Find single retailers that carry every selected component in sample data
  const singleShopTotals = []
  for (const shop of shops) {
    let total = 0
    let coversAll = true
    for (const { product } of selectedEntries) {
      const offer = product.shopPrices.find(sp => sp.shopId === shop.id)
      if (!offer) {
        coversAll = false
        break
      }
      total += offer.price
    }
    if (coversAll) {
      singleShopTotals.push({
        shopId: shop.id,
        shopName: shop.name,
        total,
      })
    }
  }
  singleShopTotals.sort((a, b) => a.total - b.total)

  const cheapestSingleShop = singleShopTotals[0] ?? null
  const splitVsSingleShopSavings = cheapestSingleShop
    ? cheapestSingleShop.total - multiShopTotal
    : 0

  return {
    available: true,
    breakdown,
    multiShopTotal,
    averageTotal,
    savingsVsAverage: Math.max(0, averageTotal - multiShopTotal),
    cheapestSingleShop,
    splitVsSingleShopSavings,
    uniqueShopCount: new Set(breakdown.map(b => b.shopId)).size,
  }
}
