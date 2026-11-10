/**
 * User-Submitted Price Reports & Evidence Image Upload Service.
 *
 * Security guarantees:
 * - Validates price bounds, required fields, and evidence image MIME/size before sending.
 * - Never sends client-controlled `status: 'approved'`, `verified: true`, or moderator fields.
 * - Supports Demo Mode local persistence when Supabase is unconfigured.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { PRODUCT_CATALOG, BD_SHOPS } from '../data/productCatalog.js'
import {
  validatePriceReportInput,
  validateEvidenceFile,
  sanitizeStorageFilename,
} from '../utils/validation.js'

const DEMO_SUBMISSIONS_KEY = 'pcpulse_demo_submissions'
const EVIDENCE_BUCKET = 'price-evidence'

function loadDemoSubmissions() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_SUBMISSIONS_KEY) ?? '[]')
  } catch {
    return []
  }
}

function saveDemoSubmissions(items) {
  try {
    localStorage.setItem(DEMO_SUBMISSIONS_KEY, JSON.stringify(items))
  } catch {
    // ignore quota errors
  }
}

/**
 * Upload an evidence image to the private `price-evidence` Storage bucket
 * under the user's own `<userId>/` folder.
 */
export async function uploadEvidenceImage(file, userId, client = supabase) {
  const fileCheck = validateEvidenceFile(file)
  if (!fileCheck.valid) {
    return { path: null, error: fileCheck.error }
  }
  if (!file) {
    return { path: null, error: null }
  }
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return { path: `demo/${Date.now()}-${sanitizeStorageFilename(file.name)}`, error: null }
  }
  if (!userId) {
    return { path: null, error: 'Authentication is required to upload price evidence.' }
  }

  const safeName = sanitizeStorageFilename(file.name)
  const objectPath = `${userId}/${Date.now()}-${safeName}`

  const { error } = await client.storage
    .from(EVIDENCE_BUCKET)
    .upload(objectPath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type,
    })

  if (error) {
    return { path: null, error: error.message || 'Evidence upload failed.' }
  }

  return { path: objectPath, error: null }
}

/**
 * Create a temporary signed URL for viewing a private evidence image.
 */
export async function getEvidenceSignedUrl(evidencePath, client = supabase) {
  if (!evidencePath) return { url: null, error: null }
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return { url: null, error: null }
  }

  const { data, error } = await client.storage
    .from(EVIDENCE_BUCKET)
    .createSignedUrl(evidencePath, 600)

  if (error) {
    return { url: null, error: error.message }
  }
  return { url: data?.signedUrl ?? null, error: null }
}

/**
 * Submit a new price report (always enters with `status = 'pending'` and `verified = false`).
 */
export async function submitPriceReport(payload, evidenceFile, userId, client = supabase) {
  const validation = validatePriceReportInput(payload)
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Invalid submission fields.'
    return { data: null, errors: validation.errors, error: firstMsg }
  }

  const fileCheck = validateEvidenceFile(evidenceFile)
  if (!fileCheck.valid) {
    return { data: null, errors: { evidence: fileCheck.error }, error: fileCheck.error }
  }

  const { productId, shopId, price, stockStatus, warranty, reportedAt, notes } =
    validation.sanitized

  // Demo Mode fallback (local only)
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const prod = PRODUCT_CATALOG.find(p => p.id === productId)
    const shop = BD_SHOPS.find(s => s.id === shopId)
    const newItem = {
      id: `demo-rep-${Date.now()}`,
      product_id: productId,
      shop_id: shopId,
      productName: prod?.name ?? productId,
      shopName: shop?.name ?? shopId,
      price,
      stock_status: stockStatus,
      warranty,
      reported_at: reportedAt,
      status: 'pending',
      verified: false,
      evidence_path: evidenceFile ? sanitizeStorageFilename(evidenceFile.name) : null,
      notes,
      created_at: new Date().toISOString(),
    }
    const existing = loadDemoSubmissions()
    saveDemoSubmissions([newItem, ...existing])
    return { data: newItem, errors: {}, error: null, isDemo: true }
  }

  if (!userId) {
    return {
      data: null,
      errors: {},
      error: 'You must be signed in to submit a price report.',
    }
  }

  let evidencePath = null
  if (evidenceFile) {
    const uploadRes = await uploadEvidenceImage(evidenceFile, userId, client)
    if (uploadRes.error) {
      return { data: null, errors: { evidence: uploadRes.error }, error: uploadRes.error }
    }
    evidencePath = uploadRes.path
  }

  // Strictly whitelist insert payload; server RLS & trigger enforce pending/unverified state
  const insertRow = {
    product_id: productId,
    shop_id: shopId,
    submitted_by: userId,
    price,
    stock_status: stockStatus,
    warranty,
    reported_at: reportedAt,
    status: 'pending',
    verified: false,
    evidence_path: evidencePath,
    notes,
  }

  const { data, error } = await client
    .from('price_reports')
    .insert(insertRow)
    .select('*, products(name, model, category), shops(name, short_name)')
    .single()

  if (error) {
    return {
      data: null,
      errors: {},
      error: error.message || 'Failed to submit price report.',
    }
  }

  return { data, errors: {}, error: null, isDemo: false }
}

/**
 * Fetch the authenticated user's own submitted price reports.
 */
export async function fetchMyPriceReports(userId, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return { data: loadDemoSubmissions(), isDemo: true, error: null }
  }

  if (!userId) {
    return { data: [], isDemo: false, error: null }
  }

  const { data, error } = await client
    .from('price_reports')
    .select('*, products(name, model, category), shops(name, short_name)')
    .eq('submitted_by', userId)
    .order('created_at', { ascending: false })

  if (error) {
    return { data: [], isDemo: false, error: error.message }
  }

  const normalized = (data ?? []).map(row => ({
    ...row,
    productName: row.products?.name ?? 'Unknown Product',
    shopName: row.shops?.name ?? 'Unknown Shop',
  }))

  return { data: normalized, isDemo: false, error: null }
}

/**
 * Edit an eligible own pending submission (never alters status/verified).
 */
export async function updateMyPriceReport(reportId, updates, userId, client = supabase) {
  const priceCheck =
    updates.price !== undefined
      ? validatePriceReportInput({
          productId: 'placeholder',
          shopId: 'placeholder',
          price: updates.price,
          stockStatus: updates.stockStatus ?? 'In Stock',
          warranty: updates.warranty ?? 'Official Warranty',
          notes: updates.notes ?? '',
        })
      : null

  if (priceCheck && !priceCheck.valid) {
    return {
      data: null,
      error: Object.values(priceCheck.errors)[0] || 'Invalid update values.',
    }
  }

  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const items = loadDemoSubmissions()
    const target = items.find(i => i.id === reportId)
    if (!target || target.status !== 'pending') {
      return { data: null, error: 'Only pending submissions can be edited.' }
    }
    const updated = items.map(i =>
      i.id === reportId
        ? {
            ...i,
            price: priceCheck ? priceCheck.sanitized.price : i.price,
            stock_status: updates.stockStatus ?? i.stock_status,
            notes: updates.notes !== undefined ? updates.notes : i.notes,
          }
        : i
    )
    saveDemoSubmissions(updated)
    return { data: updated.find(i => i.id === reportId), error: null }
  }

  if (!userId) {
    return { data: null, error: 'Authentication required.' }
  }

  // Strictly allow editing user-editable fields only; RLS enforces `submitted_by = auth.uid() AND status = 'pending'`
  const patch = {}
  if (priceCheck) {
    patch.price = priceCheck.sanitized.price
    patch.stock_status = priceCheck.sanitized.stockStatus
    patch.warranty = priceCheck.sanitized.warranty
    patch.notes = priceCheck.sanitized.notes
  }

  const { data, error } = await client
    .from('price_reports')
    .update(patch)
    .eq('id', reportId)
    .eq('submitted_by', userId)
    .eq('status', 'pending')
    .select()
    .single()

  if (error) {
    return { data: null, error: error.message || 'Could not update submission.' }
  }

  return { data, error: null }
}

/**
 * Delete an eligible own submission (`pending` or `rejected` only).
 */
export async function deleteMyPriceReport(reportId, evidencePath, userId, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const items = loadDemoSubmissions()
    const target = items.find(i => i.id === reportId)
    if (!target || !['pending', 'rejected'].includes(target.status)) {
      return { error: 'Approved submissions cannot be deleted.' }
    }
    saveDemoSubmissions(items.filter(i => i.id !== reportId))
    return { error: null }
  }

  if (!userId) {
    return { error: 'Authentication required.' }
  }

  const { error } = await client
    .from('price_reports')
    .delete()
    .eq('id', reportId)
    .eq('submitted_by', userId)

  if (error) {
    return { error: error.message || 'Could not delete submission.' }
  }

  if (evidencePath) {
    await client.storage.from(EVIDENCE_BUCKET).remove([evidencePath])
  }

  return { error: null }
}
