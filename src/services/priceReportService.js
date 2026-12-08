/**
 * User-Submitted Price Reports & Evidence Image Upload Service.
 * Connects strictly to Supabase (PostgreSQL + Private Storage Bucket).
 */

import { supabase, supabaseConfigError as configError } from '../lib/supabaseClient.js'

const supabaseConfigError = configError || 'Supabase client is not available.'
import {
  validatePriceReportInput,
  validateEvidenceFile,
  sanitizeStorageFilename,
} from '../utils/validation.js'

const EVIDENCE_BUCKET = 'price-evidence'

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
  if (!client) {
    return { path: null, error: supabaseConfigError }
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
  if (!evidencePath || !client) return { url: null, error: null }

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

  if (!client) {
    return { data: null, errors: {}, error: supabaseConfigError }
  }

  if (!userId) {
    return {
      data: null,
      errors: {},
      error: 'You must be signed in to submit a price report.',
    }
  }

  const { productId, shopId, price, stockStatus, warranty, reportedAt, sourceUrl, notes } =
    validation.sanitized

  let evidencePath = null
  if (evidenceFile) {
    const uploadRes = await uploadEvidenceImage(evidenceFile, userId, client)
    if (uploadRes.error) {
      return { data: null, errors: { evidence: uploadRes.error }, error: uploadRes.error }
    }
    evidencePath = uploadRes.path
  }

  // Strictly whitelist insert payload; RLS & DB trigger force pending + unverified state
  const insertRow = {
    product_id: productId,
    shop_id: shopId,
    submitted_by: userId,
    price,
    stock_status: stockStatus,
    warranty,
    reported_at: reportedAt,
    source_url: sourceUrl,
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

  return { data, errors: {}, error: null }
}

/**
 * Fetch the authenticated user's own submitted price reports.
 */
export async function fetchMyPriceReports(userId, client = supabase) {
  if (!client) {
    return { data: [], error: supabaseConfigError }
  }

  if (!userId) {
    return { data: [], error: null }
  }

  const { data, error } = await client
    .from('price_reports')
    .select('*, products(name, model, category), shops(name, short_name)')
    .eq('submitted_by', userId)
    .order('created_at', { ascending: false })

  if (error) {
    return { data: [], error: error.message }
  }

  const normalized = (data ?? []).map(row => ({
    ...row,
    productName: row.products?.name ?? 'Unknown Product',
    shopName: row.shops?.name ?? 'Unknown Shop',
  }))

  return { data: normalized, error: null }
}

/**
 * Edit an eligible own pending submission (never alters status/verified).
 */
export async function updateMyPriceReport(reportId, updates, userId, client = supabase) {
  if (!client) {
    return { data: null, error: supabaseConfigError }
  }
  if (!userId) {
    return { data: null, error: 'Authentication required.' }
  }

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
 * Delete an eligible own submission (`pending` or `rejected` only via RLS).
 */
export async function deleteMyPriceReport(reportId, evidencePath, userId, client = supabase) {
  if (!client) {
    return { error: supabaseConfigError }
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
