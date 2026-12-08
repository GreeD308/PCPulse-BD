/**
 * Client-side input & file validation helpers for PCPulse BD.
 * Mirrors database CHECK constraints and Storage bucket limits.
 */

export const MIN_PRICE_BDT = 100
export const MAX_PRICE_BDT = 2000000
export const MAX_EVIDENCE_BYTES = 5 * 1024 * 1024 // 5 MB
export const ALLOWED_EVIDENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export const ALLOWED_EVIDENCE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']
export const ALLOWED_STOCK_STATUSES = ['In Stock', 'Limited Stock', 'Out of Stock']

/**
 * Validate a BDT price or target price integer within acceptable hardware bounds.
 *
 * @param {string|number} rawPrice
 * @param {string} [label='Price']
 * @returns {{ valid: boolean, error: string|null, value: number|null }}
 */
export function validatePriceValue(rawPrice, label = 'Price') {
  if (rawPrice === '' || rawPrice === null || rawPrice === undefined) {
    return { valid: false, error: `${label} is required.`, value: null }
  }

  const parsed = Number(rawPrice)
  if (!Number.isFinite(parsed) || !Number.isInteger(parsed)) {
    return { valid: false, error: `${label} must be a whole BDT amount.`, value: null }
  }

  if (parsed < MIN_PRICE_BDT || parsed > MAX_PRICE_BDT) {
    return {
      valid: false,
      error: `${label} must be between ৳${MIN_PRICE_BDT.toLocaleString('en-BD')} and ৳${MAX_PRICE_BDT.toLocaleString('en-BD')}.`,
      value: null,
    }
  }

  return { valid: true, error: null, value: parsed }
}

/**
 * Validate a user-submitted price report payload.
 */
export function validatePriceReportInput({
  productId,
  shopId,
  price,
  stockStatus = 'In Stock',
  warranty = 'Official Warranty',
  reportedAt,
  notes = '',
}) {
  const errors = {}

  if (!productId || String(productId).trim() === '') {
    errors.productId = 'Please select a product.'
  }

  if (!shopId || String(shopId).trim() === '') {
    errors.shopId = 'Please select a shop.'
  }

  const priceCheck = validatePriceValue(price, 'Price (BDT)')
  if (!priceCheck.valid) {
    errors.price = priceCheck.error
  }

  if (!ALLOWED_STOCK_STATUSES.includes(stockStatus)) {
    errors.stockStatus = 'Invalid stock availability option.'
  }

  const cleanWarranty = String(warranty ?? '').trim() || 'Official Warranty'
  if (cleanWarranty.length > 60) {
    errors.warranty = 'Warranty description must be 60 characters or less.'
  }

  const cleanNotes = String(notes ?? '').trim()
  if (cleanNotes.length > 500) {
    errors.notes = 'Notes must be 500 characters or less.'
  }

  let parsedDateIso = new Date().toISOString()
  if (reportedAt) {
    const dt = new Date(reportedAt)
    if (Number.isNaN(dt.getTime())) {
      errors.reportedAt = 'Invalid report date.'
    } else if (dt.getTime() > Date.now() + 5 * 60 * 1000) {
      errors.reportedAt = 'Report date cannot be in the future.'
    } else {
      parsedDateIso = dt.toISOString()
    }
  }

  let cleanSourceUrl = String(arguments[0]?.sourceUrl ?? '').trim()
  if (cleanSourceUrl) {
    if (!/^https?:\/\//i.test(cleanSourceUrl)) {
      errors.sourceUrl = 'Source URL must begin with http:// or https://'
    } else if (cleanSourceUrl.length > 300) {
      errors.sourceUrl = 'Source URL must be 300 characters or less.'
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      productId: String(productId ?? '').trim(),
      shopId: String(shopId ?? '').trim(),
      price: priceCheck.value,
      stockStatus,
      warranty: cleanWarranty,
      reportedAt: parsedDateIso,
      sourceUrl: cleanSourceUrl || null,
      notes: cleanNotes || null,
    },
  }
}

/**
 * Validate an optional evidence image upload (type, extension, and size <= 5 MB).
 */
export function validateEvidenceFile(file) {
  if (!file) {
    return { valid: true, error: null }
  }

  if (typeof file.size !== 'number' || file.size <= 0) {
    return { valid: false, error: 'Selected image file is empty.' }
  }

  if (file.size > MAX_EVIDENCE_BYTES) {
    return { valid: false, error: 'Evidence image must be 5 MB or smaller.' }
  }

  if (!ALLOWED_EVIDENCE_MIME_TYPES.includes(file.type)) {
    return {
      valid: false,
      error: 'Only JPG, PNG, or WebP images are allowed for price evidence.',
    }
  }

  const ext = String(file.name ?? '')
    .split('.')
    .pop()
    ?.toLowerCase()
  if (!ext || !ALLOWED_EVIDENCE_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      error: 'Invalid file extension. Accepted formats: .jpg, .jpeg, .png, .webp.',
    }
  }

  return { valid: true, error: null }
}

/**
 * Validate a price alert creation payload.
 */
export function validatePriceAlertInput({ productId, targetPrice }) {
  const errors = {}
  if (!productId || String(productId).trim() === '') {
    errors.productId = 'Please select a product.'
  }

  const priceCheck = validatePriceValue(targetPrice, 'Target price')
  if (!priceCheck.valid) {
    errors.targetPrice = priceCheck.error
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    sanitized: {
      productId: String(productId ?? '').trim(),
      targetPrice: priceCheck.value,
    },
  }
}

/**
 * Sanitize filename before storing inside Supabase Storage object key.
 */
export function sanitizeStorageFilename(filename = 'evidence.jpg') {
  return String(filename)
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 80)
}
