/**
 * Reusable price analysis & transparent statistical forecasting utilities.
 *
 * Pure functions only — zero UI/React dependencies so all calculations can be
 * tested independently and shared across Market Trends components.
 */

export const MIN_FORECAST_POINTS = 5

const PERIOD_DAYS = {
  '30d': 30,
  '3m': 90,
  '6m': 180,
  '1y': 365,
  '2y': 730,
}

const FORECAST_STEP_LABELS = {
  '30d': ['+10 Days (Est.)', '+20 Days (Est.)', '+30 Days (Est.)'],
  '3m': ['+2 Wks (Est.)', '+4 Wks (Est.)', '+6 Wks (Est.)'],
  '6m': ['Q1 2027 (Est.)', 'Q2 2027 (Est.)', 'Q3 2027 (Est.)'],
  '1y': ['Q1 2027 (Est.)', 'Q2 2027 (Est.)', 'Q3 2027 (Est.)'],
  '2y': ['Q1 2027 (Est.)', 'Q2 2027 (Est.)', 'Q3 2027 (Est.)'],
}

/**
 * Filter historical records to those within `days` ending on `referenceDate`.
 * Sorted chronologically ascending.
 *
 * @param {Array<{date: string, label: string, price: number}>} records
 * @param {'30d'|'3m'|'6m'|'1y'} periodId
 * @param {string} [referenceDate='2026-11-15']
 */
export function filterHistoryByPeriod(records, periodId, referenceDate = '2026-11-15') {
  if (!Array.isArray(records) || records.length === 0) return []
  const days = PERIOD_DAYS[periodId] ?? 180
  const endMs = new Date(`${referenceDate}T23:59:59Z`).getTime()
  const startMs = endMs - days * 24 * 60 * 60 * 1000

  return records
    .filter(r => {
      const ts = new Date(`${r.date}T12:00:00Z`).getTime()
      return !Number.isNaN(ts) && ts >= startMs && ts <= endMs
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
}

/**
 * Compute summary statistics for a filtered series of price records.
 * Returns null if `records` is empty.
 *
 * @param {Array<{date: string, label: string, price: number}>} records
 */
export function calculatePriceStats(records) {
  if (!Array.isArray(records) || records.length === 0) return null

  const prices = records.map(r => r.price)
  const count = prices.length
  const start = prices[0]
  const current = prices[count - 1]
  const min = Math.min(...prices)
  const max = Math.max(...prices)
  const sum = prices.reduce((acc, v) => acc + v, 0)
  const average = Math.round(sum / count)

  const changeBDT = current - start
  const changePct = start > 0 ? Number(((changeBDT / start) * 100).toFixed(1)) : 0

  const variance =
    count > 1
      ? prices.reduce((acc, v) => acc + (v - average) ** 2, 0) / (count - 1)
      : 0
  const stdDev = Math.round(Math.sqrt(variance))
  const volatilityPct = average > 0 ? Number(((stdDev / average) * 100).toFixed(1)) : 0

  const rangeSpan = max - min
  const rangePositionPct =
    rangeSpan > 0 ? Math.round(((current - min) / rangeSpan) * 100) : 50

  return {
    count,
    start,
    current,
    min,
    max,
    average,
    changeBDT,
    changePct,
    stdDev,
    volatilityPct,
    rangePositionPct,
  }
}

/**
 * Classify current market status using explicit thresholds comparing the
 * latest observed price against the period average and range.
 *
 * Rules:
 * - Good Time to Buy: current price is >= 2.5% below period average,
 *   OR within 1.5% of period minimum while period trend is flat/falling (<= +0.5%).
 * - High Price: current price is >= 2.5% above period average,
 *   OR within 1.5% of period maximum while period trend is rising (> +2%).
 * - Normal Market: otherwise.
 *
 * @param {ReturnType<typeof calculatePriceStats>} stats
 */
export function evaluateMarketStatus(stats) {
  if (!stats) return null

  const deviationPct =
    stats.average > 0
      ? Number((((stats.current - stats.average) / stats.average) * 100).toFixed(1))
      : 0

  const nearLow = stats.min > 0 && stats.current <= stats.min * 1.015 && stats.changePct <= 0.5
  const nearHigh = stats.max > 0 && stats.current >= stats.max * 0.985 && stats.changePct > 2

  if (deviationPct <= -2.5 || nearLow) {
    return {
      status: 'Good Time to Buy',
      variant: 'success',
      deviationPct,
      rationale:
        deviationPct <= -2.5
          ? `Latest sample is ${Math.abs(deviationPct)}% below the period average.`
          : 'Latest sample is sitting near the lowest observed price for this period.',
    }
  }

  if (deviationPct >= 2.5 || nearHigh) {
    return {
      status: 'High Price',
      variant: 'danger',
      deviationPct,
      rationale:
        deviationPct >= 2.5
          ? `Latest sample is ${deviationPct}% above the period average.`
          : 'Latest sample is near the highest observed price in an upward trend.',
    }
  }

  return {
    status: 'Normal Market',
    variant: 'info',
    deviationPct,
    rationale: `Latest sample is within ±2.5% (${deviationPct > 0 ? '+' : ''}${deviationPct}%) of the period average.`,
  }
}

/**
 * Compute a transparent statistical baseline forecast using Ordinary Least Squares (OLS)
 * linear regression over the filtered historical observations, dampened slightly for
 * longer projections, plus prediction intervals derived from historical residual error.
 *
 * Requires at least MIN_FORECAST_POINTS (5) observations; otherwise returns
 * `{ available: false, ... }`.
 *
 * @param {Array<{date: string, label: string, price: number}>} records
 * @param {'30d'|'3m'|'6m'|'1y'} periodId
 */
export function generatePriceForecast(records, periodId = '6m') {
  if (!Array.isArray(records) || records.length < MIN_FORECAST_POINTS) {
    return {
      available: false,
      requiredPoints: MIN_FORECAST_POINTS,
      actualPoints: Array.isArray(records) ? records.length : 0,
      reason: `At least ${MIN_FORECAST_POINTS} historical observations are required in the selected window to calculate a baseline estimate.`,
    }
  }

  const n = records.length
  const y = records.map(r => r.price)

  // OLS linear fit: y = intercept + slope * x for x = 0 .. n-1
  const meanX = (n - 1) / 2
  const meanY = y.reduce((a, b) => a + b, 0) / n

  let num = 0
  let den = 0
  for (let i = 0; i < n; i++) {
    const dx = i - meanX
    num += dx * (y[i] - meanY)
    den += dx * dx
  }

  const slope = den > 0 ? num / den : 0
  const intercept = meanY - slope * meanX

  // Residual standard error (degrees of freedom = n - 2)
  let rss = 0
  for (let i = 0; i < n; i++) {
    const fitted = intercept + slope * i
    const err = y[i] - fitted
    rss += err * err
  }
  const rawSE = n > 2 ? Math.sqrt(rss / (n - 2)) : 0
  // Enforce a minimum uncertainty floor of 1.5% of the latest price so flat lines
  // still communicate realistic market uncertainty.
  const latestPrice = y[n - 1]
  const minFloorSE = latestPrice * 0.015
  const effectiveSE = Math.max(rawSE, minFloorSE)

  // Project 3 steps forward anchored from latestPrice with gradual slope dampening (0.75^k)
  const stepLabels = FORECAST_STEP_LABELS[periodId] ?? FORECAST_STEP_LABELS['6m']
  const steps = []
  let runningMid = latestPrice

  for (let k = 1; k <= stepLabels.length; k++) {
    const dampenedDelta = slope * Math.pow(0.75, k - 1)
    runningMid = Math.max(100, Math.round(runningMid + dampenedDelta))

    // Prediction half-width expands with sqrt(k) (~80% heuristic band: 1.28 * SE)
    const halfWidth = Math.round(1.28 * effectiveSE * Math.sqrt(k))
    const low = Math.max(100, runningMid - halfWidth)
    const high = runningMid + halfWidth

    steps.push({
      label: stepLabels[k - 1],
      mid: runningMid,
      low,
      high,
      range: [low, high],
    })
  }

  const finalStep = steps[steps.length - 1]
  const projectedChangeBDT = finalStep.mid - latestPrice
  const projectedChangePct =
    latestPrice > 0 ? Number(((projectedChangeBDT / latestPrice) * 100).toFixed(1)) : 0

  let direction = 'stable'
  if (projectedChangePct <= -1.2) direction = 'downward'
  else if (projectedChangePct >= 1.2) direction = 'upward'

  const uncertaintyPct =
    finalStep.mid > 0
      ? Number((((finalStep.high - finalStep.low) / (2 * finalStep.mid)) * 100).toFixed(1))
      : 0

  let volatilityLevel = 'Low'
  if (uncertaintyPct >= 6) volatilityLevel = 'High'
  else if (uncertaintyPct >= 3) volatilityLevel = 'Moderate'

  // Build combined chart series seamlessly connecting last observed point to forecast
  const chartSeries = records.map((r, idx) => {
    const isAnchor = idx === n - 1
    return {
      label: r.label,
      date: r.date,
      historicalPrice: r.price,
      forecastMid: isAnchor ? r.price : null,
      forecastLow: isAnchor ? r.price : null,
      forecastHigh: isAnchor ? r.price : null,
      forecastRange: isAnchor ? [r.price, r.price] : null,
      isForecast: false,
    }
  })

  for (const s of steps) {
    chartSeries.push({
      label: s.label,
      date: null,
      historicalPrice: null,
      forecastMid: s.mid,
      forecastLow: s.low,
      forecastHigh: s.high,
      forecastRange: s.range,
      isForecast: true,
    })
  }

  return {
    available: true,
    requiredPoints: MIN_FORECAST_POINTS,
    actualPoints: n,
    anchorIndex: n - 1,
    anchorLabel: records[n - 1].label,
    steps,
    chartSeries,
    estimatedRange: {
      low: finalStep.low,
      mid: finalStep.mid,
      high: finalStep.high,
      horizonLabel: finalStep.label.replace(' (Est.)', ''),
    },
    projectedChangeBDT,
    projectedChangePct,
    direction,
    volatilityLevel,
    uncertaintyPct,
    methodSummary:
      'Dampened linear trend (OLS regression) across selected historical samples with ±1.28σ residual error bands.',
  }
}

/**
 * Evaluate explicit transparent rules to produce a "Should I Buy Now?" recommendation.
 *
 * Rules evaluated:
 * 1. Below or near period average (deviation <= -2% favorable, >= +2.5% unfavorable).
 * 2. Position in [min, max] range (<= 40% means closer to period low than peak).
 * 3. Price trajectory: rising/stable vs. still dropping steeply (change <= -5% or downward forecast).
 *
 * @param {object} params
 * @param {ReturnType<typeof calculatePriceStats>} params.stats
 * @param {ReturnType<typeof evaluateMarketStatus>} params.marketStatus
 * @param {ReturnType<typeof generatePriceForecast>} params.forecast
 */
export function getBuyRecommendation({ stats, marketStatus, forecast }) {
  if (!stats || !marketStatus) return null

  const ruleBelowAvg = marketStatus.deviationPct <= -1.5
  const ruleNearBottom = stats.rangePositionPct <= 40
  const isRisingOrStable =
    forecast && forecast.available
      ? forecast.direction !== 'downward'
      : stats.changePct >= -3.0

  const rulesEvaluated = [
    {
      rule: 'Price vs. Period Average',
      passed: ruleBelowAvg,
      detail:
        marketStatus.deviationPct <= 0
          ? `${Math.abs(marketStatus.deviationPct)}% below period average (target: ≤ -1.5%)`
          : `${marketStatus.deviationPct}% above period average (target: ≤ -1.5%)`,
    },
    {
      rule: 'Position Within Period Range',
      passed: ruleNearBottom,
      detail: `At ${stats.rangePositionPct}% of min–max range (target: ≤ 40% / lower half)`,
    },
    {
      rule: 'Price Trajectory Check',
      passed: isRisingOrStable || marketStatus.status === 'Good Time to Buy',
      detail:
        forecast && forecast.available
          ? `Baseline projection is ${forecast.direction} (${forecast.projectedChangePct > 0 ? '+' : ''}${forecast.projectedChangePct}%)`
          : `Observed period change is ${stats.changePct > 0 ? '+' : ''}${stats.changePct}%`,
    },
  ]

  // Decision logic using the explicit status and rules
  if (marketStatus.status === 'High Price') {
    return {
      verdict: 'Wait if Possible',
      tone: 'warning',
      summary:
        'Current sampled prices sit noticeably above the period average. Waiting for a restock or seasonal dip could save money unless you need the build immediately.',
      rulesEvaluated,
    }
  }

  if (marketStatus.status === 'Good Time to Buy') {
    if (forecast?.available && forecast.direction === 'downward' && forecast.projectedChangePct <= -3.5) {
      return {
        verdict: 'Good Value — Could Dip Slightly Further',
        tone: 'info',
        summary:
          'Prices are already below the historical average, though the baseline trend still points slightly downward. Reasonable to buy now or monitor for another 1–2 weeks.',
        rulesEvaluated,
      }
    }
    return {
      verdict: 'Yes — Good Time to Buy',
      tone: 'success',
      summary:
        'Current pricing is below the period average and near the lower end of observed prices for this timeframe.',
      rulesEvaluated,
    }
  }

  // Normal Market
  if (ruleNearBottom && !isRisingOrStable) {
    return {
      verdict: 'Neutral — Monitor Briefly',
      tone: 'info',
      summary:
        'Prices are near normal averages with a gentle downward drift. Buying now is reasonable, or watch briefly for a deal.',
      rulesEvaluated,
    }
  }

  return {
    verdict: 'Neutral — Buy If Needed',
    tone: 'info',
    summary:
      'Pricing is within normal bounds around the period average with no extreme spikes. Safe to purchase if completing a build.',
    rulesEvaluated,
  }
}

/**
 * Build a concise, transparent explanation of the historical trend and forecast uncertainty.
 */
export function buildTrendExplanation({ productName, periodLabel, stats, marketStatus, forecast }) {
  if (!stats || !marketStatus) return null

  const directionWord =
    stats.changeBDT < 0 ? 'declined' : stats.changeBDT > 0 ? 'increased' : 'remained flat'

  const absChange = Math.abs(stats.changeBDT).toLocaleString('en-BD')
  const trendSummary = `${productName} ${directionWord} by ৳${absChange} (${Math.abs(stats.changePct)}%) across ${stats.count} sampled observations over the ${periodLabel.toLowerCase()} window, trading between ৳${stats.min.toLocaleString('en-BD')} and ৳${stats.max.toLocaleString('en-BD')}.`

  let uncertaintyNote = ''
  if (!forecast || !forecast.available) {
    uncertaintyNote = `Only ${stats.count} observation${stats.count === 1 ? '' : 's'} exist in this window (minimum ${MIN_FORECAST_POINTS} required), so a statistical forecast cannot be computed reliably yet.`
  } else {
    uncertaintyNote = `Based on historical dispersion (${forecast.volatilityLevel.toLowerCase()} volatility, ±${forecast.uncertaintyPct}% band), the statistical baseline projects a ${forecast.direction} trajectory. Note that this statistical baseline cannot account for sudden USD/BDT exchange rate shifts, import duties, or local stock shortages.`
  }

  return {
    trendSummary,
    uncertaintyNote,
  }
}
