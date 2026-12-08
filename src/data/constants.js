/**
 * Lightweight UI constants (no sample datasets). Real catalog data comes from Supabase.
 */

export const DEFAULT_CATEGORIES = [
  'CPU',
  'GPU',
  'RAM',
  'SSD',
  'HDD',
  'Motherboard',
  'PSU',
  'Monitor',
  'Case',
  'Cooler',
]

export const SORT_OPTIONS = [
  { value: 'price-asc', label: 'Lowest Price' },
  { value: 'price-desc', label: 'Highest Price' },
  { value: 'drop-desc', label: 'Biggest Price Drop' },
  { value: 'name-asc', label: 'Name A–Z' },
]

export const TIME_PERIODS = [
  { id: '30d', label: '30 Days', shortLabel: '30D', days: 30 },
  { id: '3m', label: '3 Months', shortLabel: '3M', days: 90 },
  { id: '6m', label: '6 Months', shortLabel: '6M', days: 180 },
  { id: '1y', label: '1 Year', shortLabel: '1Y', days: 365 },
  { id: '2y', label: '2 Years', shortLabel: '2Y', days: 730 },
]
