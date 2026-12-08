/**
 * Production Admin Panel Service Layer — strictly connected to Supabase PostgreSQL & Storage.
 * Every admin operation relies on server-side PostgreSQL RLS (`public.is_admin()`).
 */

import { supabase, supabaseConfigError as configError } from '../lib/supabaseClient.js'

const supabaseConfigError = configError || 'Supabase client is not available.'
import { validatePriceReportInput, validateEvidenceFile, sanitizeStorageFilename } from '../utils/validation.js'
import {
  recomputeAllProductMetrics,
  evaluatePotentialDealsFromMetrics,
} from '../utils/adminAutomation.js'
import { fetchAllRows } from '../lib/supabaseQuery.js'

const EVIDENCE_BUCKET = 'price-evidence'

async function logSupabaseAudit(
  client,
  actor,
  { action, entityType, entityId, summary, beforeData, afterData, reason }
) {
  try {
    await client.from('admin_audit_logs').insert({
      actor_id: actor?.id ?? null,
      actor_email: actor?.email ?? null,
      action,
      entity_type: entityType,
      entity_id: entityId ? String(entityId) : null,
      summary,
      before_data: beforeData ?? null,
      after_data: afterData ?? null,
      reason: reason ?? null,
    })
  } catch {
    // non-fatal audit log failure
  }
}

// ─── 1. ADMIN DASHBOARD & ACTIVITY ───────────────────────────────────────────
export async function getAdminDashboardOverview(client = supabase) {
  if (!client) {
    return { counts: null, recentPrices: [], recentActivity: [], error: supabaseConfigError }
  }

  try {
    const [prodRes, shopRes, reportsRes, dealsRes, logsRes, totalRes, pendingRes, approvedRes] =
      await Promise.all([
        client.from('products').select('id').eq('is_active', true),
        client.from('shops').select('id').eq('is_active', true),
        client
          .from('price_reports')
          .select('id, product_id, shop_id, price, status, verified, reported_at, products(name), shops(name)')
          .order('created_at', { ascending: false })
          .limit(8),
        client.from('deals').select('id, status').eq('status', 'approved'),
        client.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(12),
        client.from('price_reports').select('id', { count: 'exact', head: true }),
        client.from('price_reports').select('id', { count: 'exact', head: true }).eq('status', 'pending'),
        fetchAllRows(() =>
          client
            .from('price_reports')
            .select('product_id')
            .eq('status', 'approved')
            .order('id', { ascending: true })
        ),
      ])

    const err =
      prodRes.error ||
      shopRes.error ||
      reportsRes.error ||
      dealsRes.error ||
      logsRes.error ||
      totalRes.error ||
      pendingRes.error ||
      approvedRes.error
    if (err) throw err

    const activeProducts = prodRes.data ?? []

    // Count low-history products (<5 approved observations)
    const approvedCounts = new Map()
    for (const r of approvedRes.data ?? []) {
      approvedCounts.set(r.product_id, (approvedCounts.get(r.product_id) ?? 0) + 1)
    }
    const insufficientDataProducts = activeProducts.filter(
      p => (approvedCounts.get(p.id) ?? 0) < 5
    ).length

    const recentPrices = (reportsRes.data ?? []).map(r => ({
      ...r,
      productName: r.products?.name ?? r.product_id,
      shopName: r.shops?.name ?? r.shop_id,
    }))

    return {
      counts: {
        totalProducts: activeProducts.length,
        totalShops: (shopRes.data ?? []).length,
        totalPriceRecords: totalRes.count ?? 0,
        pendingSubmissions: pendingRes.count ?? 0,
        activeDeals: (dealsRes.data ?? []).length,
        insufficientDataProducts,
      },
      recentPrices,
      recentActivity: logsRes.data ?? [],
      error: null,
    }
  } catch (err) {
    return { counts: null, recentPrices: [], recentActivity: [], error: err.message }
  }
}

// ─── 2. PRODUCT MANAGEMENT ───────────────────────────────────────────────────
export async function listAdminProducts(client = supabase) {
  if (!client) return { data: [], error: supabaseConfigError }

  const [prodRes, repRes] = await Promise.all([
    client.from('products').select('*').order('created_at', { ascending: false }),
    fetchAllRows(() =>
      client
        .from('price_reports')
        .select('id, product_id, shop_id, price, stock_status, warranty, reported_at, status, verified, source_url')
        .order('id', { ascending: true })
    ),
  ])

  if (prodRes.error || repRes.error) {
    return { data: [], error: (prodRes.error || repRes.error).message }
  }

  const computed = recomputeAllProductMetrics(prodRes.data ?? [], repRes.data ?? [])
  return { data: computed, error: null }
}

export async function upsertAdminProduct(payload, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }

  const name = String(payload.name ?? '').trim()
  const brand = String(payload.brand ?? '').trim()
  const model = String(payload.model ?? '').trim()
  const category = String(payload.category ?? '').trim()
  const specs = String(payload.specs ?? '').trim()
  const tier = String(payload.tier ?? 'Standard').trim()
  const imageUrl = String(payload.image_url ?? '').trim()

  if (!name || !brand || !model || !category) {
    return { data: null, error: 'Name, brand, model, and category are required.' }
  }

  const slug =
    payload.slug ||
    `${brand}-${model}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') + `-${Date.now().toString().slice(-4)}`

  const dbRow = {
    name,
    brand,
    model,
    category,
    tier,
    specs,
    image_url: imageUrl || null,
    is_active: payload.is_active !== false,
    ...(payload.id ? {} : { slug }),
  }

  const op = payload.id
    ? client.from('products').update(dbRow).eq('id', payload.id).select().single()
    : client.from('products').insert(dbRow).select().single()

  const { data, error } = await op
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: payload.id ? 'UPDATE_PRODUCT' : 'CREATE_PRODUCT',
    entityType: 'product',
    entityId: data.id,
    summary: `${payload.id ? 'Updated' : 'Created'} product "${data.name}"`,
    afterData: data,
  })
  return { data, error: null }
}

/**
 * Archive (is_active=false) instead of deleting when an entity has price history,
 * so historical price records are always preserved.
 */
async function archiveOrDelete(client, actor, { table, fkColumn, id, entityType, label }) {
  const { count, error: countErr } = await client
    .from('price_reports')
    .select('id', { count: 'exact', head: true })
    .eq(fkColumn, id)
  if (countErr) return { error: countErr.message, archived: false }

  if ((count ?? 0) > 0) {
    const { error } = await client.from(table).update({ is_active: false }).eq('id', id)
    if (error) return { error: error.message, archived: false }
    await logSupabaseAudit(client, actor, {
      action: `ARCHIVE_${entityType.toUpperCase()}`,
      entityType,
      entityId: id,
      summary: `Archived ${entityType} ${label ?? id} (kept ${count} historical price records)`,
    })
    return { error: null, archived: true, historyCount: count }
  }

  const { error } = await client.from(table).delete().eq('id', id)
  if (error) return { error: error.message, archived: false }
  await logSupabaseAudit(client, actor, {
    action: `DELETE_${entityType.toUpperCase()}`,
    entityType,
    entityId: id,
    summary: `Deleted ${entityType} ${label ?? id}`,
  })
  return { error: null, archived: false }
}

export async function deleteAdminProduct(productId, actor, client = supabase, label) {
  if (!client) return { error: supabaseConfigError }
  return archiveOrDelete(client, actor, {
    table: 'products',
    fkColumn: 'product_id',
    id: productId,
    entityType: 'product',
    label,
  })
}

// ─── 3. CATEGORY MANAGEMENT ──────────────────────────────────────────────────
export async function listAdminCategories(client = supabase) {
  if (!client) return { data: [], error: supabaseConfigError }
  const { data, error } = await client
    .from('categories')
    .select('*')
    .order('sort_order', { ascending: true })
  return { data: data ?? [], error: error?.message ?? null }
}

export async function upsertAdminCategory(payload, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  const name = String(payload.name ?? '').trim()
  const description = String(payload.description ?? '').trim()
  const sortOrder = Number(payload.sort_order ?? 0) || 0
  if (!name) return { data: null, error: 'Category name is required.' }

  const slug = payload.slug || name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  const dbRow = {
    name,
    slug,
    description,
    sort_order: sortOrder,
    is_active: payload.is_active !== false,
  }
  const op = payload.id
    ? client.from('categories').update(dbRow).eq('id', payload.id).select().single()
    : client.from('categories').insert(dbRow).select().single()
  const { data, error } = await op
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: payload.id ? 'UPDATE_CATEGORY' : 'CREATE_CATEGORY',
    entityType: 'category',
    entityId: data.id,
    summary: `${payload.id ? 'Updated' : 'Created'} category "${name}"`,
    afterData: data,
  })
  return { data, error: null }
}

export async function deleteAdminCategory(categoryId, actor, client = supabase) {
  if (!client) return { error: supabaseConfigError }
  const { error } = await client.from('categories').delete().eq('id', categoryId)
  if (error) {
    if (error.code === '23503') {
      return {
        error:
          'This category is still assigned to products. Move those products to another category (or set the category inactive) first.',
      }
    }
    return { error: error.message }
  }
  await logSupabaseAudit(client, actor, {
    action: 'DELETE_CATEGORY',
    entityType: 'category',
    entityId: categoryId,
    summary: `Deleted category ${categoryId}`,
  })
  return { error: null }
}

// ─── 4. SHOP MANAGEMENT ──────────────────────────────────────────────────────
export async function listAdminShops(client = supabase) {
  if (!client) return { data: [], error: supabaseConfigError }
  const { data, error } = await client.from('shops').select('*').order('name', { ascending: true })
  return { data: data ?? [], error: error?.message ?? null }
}

export async function upsertAdminShop(payload, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  const name = String(payload.name ?? '').trim()
  const city = String(payload.city ?? 'Dhaka').trim()
  if (!name) return { data: null, error: 'Shop name is required.' }

  const shortName = String(payload.short_name ?? payload.shortName ?? name).trim()
  const rowFields = {
    name,
    short_name: shortName,
    city,
    address: String(payload.address ?? '').trim(),
    contact: String(payload.contact ?? '').trim(),
    website_url: String(payload.website_url ?? '').trim() || null,
    verified: Boolean(payload.verified),
    is_active: payload.is_active !== false,
  }

  const slug =
    payload.slug ||
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
  const op = payload.id
    ? client.from('shops').update(rowFields).eq('id', payload.id).select().single()
    : client.from('shops').insert({ ...rowFields, slug }).select().single()
  const { data, error } = await op
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: payload.id ? 'UPDATE_SHOP' : 'CREATE_SHOP',
    entityType: 'shop',
    entityId: data.id,
    summary: `${payload.id ? 'Updated' : 'Created'} shop "${data.name}"`,
    afterData: data,
  })
  return { data, error: null }
}

export async function deleteAdminShop(shopId, actor, client = supabase, label) {
  if (!client) return { error: supabaseConfigError }
  return archiveOrDelete(client, actor, {
    table: 'shops',
    fkColumn: 'shop_id',
    id: shopId,
    entityType: 'shop',
    label,
  })
}

// ─── 5. PRICE MANAGEMENT (ALWAYS APPEND-ONLY NEW HISTORICAL RECORD) ───────────
export async function createAdminPriceRecord(payload, evidenceFile, actor, client = supabase) {
  const check = validatePriceReportInput(payload)
  if (!check.valid) {
    return {
      data: null,
      errors: check.errors,
      error: Object.values(check.errors)[0] || 'Invalid price record values.',
    }
  }
  const fileCheck = validateEvidenceFile(evidenceFile)
  if (!fileCheck.valid) {
    return { data: null, errors: { evidence: fileCheck.error }, error: fileCheck.error }
  }

  if (!client) return { data: null, errors: {}, error: supabaseConfigError }
  if (!actor?.id) return { data: null, errors: {}, error: 'Administrator session is required.' }

  const { productId, shopId, price, stockStatus, warranty, reportedAt, sourceUrl, notes } =
    check.sanitized
  const status = payload.status === 'pending' ? 'pending' : 'approved'
  const verified = status === 'approved' && Boolean(payload.verified)

  let evidencePath = null
  if (evidenceFile) {
    const objectPath = `${actor.id}/${Date.now()}-${sanitizeStorageFilename(evidenceFile.name)}`
    const { error: uploadErr } = await client.storage.from(EVIDENCE_BUCKET).upload(objectPath, evidenceFile)
    if (uploadErr) return { data: null, errors: { evidence: uploadErr.message }, error: uploadErr.message }
    evidencePath = objectPath
  }

  const insertRow = {
    product_id: productId,
    shop_id: shopId,
    submitted_by: actor.id,
    price,
    stock_status: stockStatus,
    warranty,
    reported_at: reportedAt,
    source_url: sourceUrl,
    evidence_path: evidencePath,
    status,
    verified,
    reviewed_by: status === 'approved' ? actor.id : null,
    reviewed_at: status === 'approved' ? new Date().toISOString() : null,
    notes,
  }

  const { data, error } = await client.from('price_reports').insert(insertRow).select().single()
  if (error) return { data: null, errors: {}, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'ADD_PRICE_RECORD',
    entityType: 'price_report',
    entityId: data.id,
    summary: `Appended new price record ৳${price.toLocaleString('en-BD')} (${status}, verified=${verified})`,
    afterData: data,
  })
  return { data, errors: {}, error: null }
}

// ─── 6. PRICE HISTORY & AUDIT-TRAIL CORRECTIONS ──────────────────────────────
export async function listPriceHistory(filters = {}, client = supabase) {
  if (!client) return { data: [], auditLogs: [], error: supabaseConfigError }

  const { productId = 'ALL', shopId = 'ALL', status = 'ALL', dateFrom = '', dateTo = '' } = filters

  // Filters are applied server-side so older records remain searchable.
  let reportQuery = client
    .from('price_reports')
    .select('*, products(name), shops(name)')
    .order('reported_at', { ascending: false })
    .limit(1000)
  if (productId !== 'ALL') reportQuery = reportQuery.eq('product_id', productId)
  if (shopId !== 'ALL') reportQuery = reportQuery.eq('shop_id', shopId)
  if (status !== 'ALL') reportQuery = reportQuery.eq('status', status)
  if (dateFrom) reportQuery = reportQuery.gte('reported_at', `${dateFrom}T00:00:00`)
  if (dateTo) reportQuery = reportQuery.lte('reported_at', `${dateTo}T23:59:59.999`)

  const [repRes, logsRes] = await Promise.all([
    reportQuery,
    client.from('admin_audit_logs').select('*').order('created_at', { ascending: false }).limit(50),
  ])

  if (repRes.error) return { data: [], auditLogs: [], error: repRes.error.message }

  const enriched = (repRes.data ?? []).map(r => ({
    ...r,
    productName: r.products?.name ?? r.product_id,
    shopName: r.shops?.name ?? r.shop_id,
  }))

  return { data: enriched, auditLogs: logsRes.data ?? [], error: null }
}

export async function correctPriceHistoryRecord(reportId, updates, reason, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  const cleanReason = String(reason ?? '').trim()
  if (!cleanReason) {
    return { data: null, error: 'An audit reason is required when correcting historical records.' }
  }

  const priceNum = Number(updates.price)
  if (!Number.isInteger(priceNum) || priceNum < 100 || priceNum > 2000000) {
    return { data: null, error: 'Price must be an integer between ৳100 and ৳2,000,000.' }
  }

  const nextStatus = updates.status || 'approved'
  const nextVerified = nextStatus === 'approved' && Boolean(updates.verified)

  const { data: before } = await client.from('price_reports').select('*').eq('id', reportId).single()
  const { data, error } = await client
    .from('price_reports')
    .update({
      price: priceNum,
      status: nextStatus,
      verified: nextVerified,
      notes: updates.notes ?? null,
      edit_reason: cleanReason,
      updated_by: actor?.id ?? null,
    })
    .eq('id', reportId)
    .select()
    .single()

  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'CORRECT_PRICE_RECORD',
    entityType: 'price_report',
    entityId: reportId,
    summary: `Corrected historical record ${reportId} to ৳${priceNum.toLocaleString('en-BD')}`,
    beforeData: before,
    afterData: data,
    reason: cleanReason,
  })
  return { data, error: null }
}

export async function deletePriceHistoryRecord(reportId, reason, actor, client = supabase) {
  if (!client) return { error: supabaseConfigError }
  const cleanReason = String(reason ?? '').trim() || 'Removed invalid price record'

  const { data: before } = await client.from('price_reports').select('*').eq('id', reportId).single()
  const { error } = await client.from('price_reports').delete().eq('id', reportId)
  if (error) return { error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'DELETE_PRICE_RECORD',
    entityType: 'price_report',
    entityId: reportId,
    summary: `Deleted invalid price record ${reportId}`,
    beforeData: before,
    reason: cleanReason,
  })
  return { error: null }
}

// ─── 7. DEAL MANAGEMENT ──────────────────────────────────────────────────────
export async function listAdminDeals(client = supabase) {
  if (!client) return { data: [], products: [], shops: [], error: supabaseConfigError }

  const [prodRes, shopRes, repRes, dealsRes] = await Promise.all([
    client.from('products').select('*').eq('is_active', true),
    client.from('shops').select('*').eq('is_active', true),
    client.from('price_reports').select('*').eq('status', 'approved'),
    client.from('deals').select('*').order('created_at', { ascending: false }),
  ])

  if (prodRes.error || shopRes.error || repRes.error || dealsRes.error) {
    return {
      data: [],
      products: [],
      shops: [],
      error: (prodRes.error || shopRes.error || repRes.error || dealsRes.error).message,
    }
  }

  const computed = recomputeAllProductMetrics(prodRes.data ?? [], repRes.data ?? [])
  const prodMap = new Map(computed.map(p => [p.id, p]))
  const shopMap = new Map((shopRes.data ?? []).map(s => [s.id, s.name]))

  // Auto-evaluated candidate deals from approved shop prices
  const candidates = evaluatePotentialDealsFromMetrics(computed, dealsRes.data ?? [], 10)
  const seenIds = new Set(candidates.map(c => c.id))

  // Also include manual deals stored directly in `deals` table
  const manualOnly = (dealsRes.data ?? [])
    .filter(d => !seenIds.has(d.id))
    .map(d => {
      const prod = prodMap.get(d.product_id)
      return {
        ...d,
        productName: prod?.name ?? d.product_id,
        category: prod?.category ?? 'Component',
        shopName: shopMap.get(d.shop_id) ?? d.shop_id,
        isExceptional: Number(d.discount_pct) >= 10,
        sourceVerified: d.verified === true,
        reportDate: new Date(d.created_at).toLocaleDateString('en-GB'),
      }
    })

  return {
    data: [
      ...manualOnly,
      ...candidates.map(c => ({ ...c, shopName: shopMap.get(c.shop_id) ?? c.shop_id })),
    ],
    products: computed,
    shops: shopRes.data ?? [],
    error: null,
  }
}

export async function createManualDeal(payload, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }

  const reportedPrice = Number(payload.reportedPrice)
  const referenceAverage = Number(payload.referenceAverage)
  if (!payload.productId || !payload.shopId) {
    return { data: null, error: 'Product and shop are required.' }
  }
  if (!Number.isInteger(reportedPrice) || reportedPrice < 100) {
    return { data: null, error: 'Reported deal price must be at least ৳100.' }
  }
  if (!Number.isInteger(referenceAverage) || referenceAverage <= reportedPrice) {
    return { data: null, error: 'Reference average must be greater than deal price.' }
  }

  const savingsBdt = referenceAverage - reportedPrice
  const discountPct = Number(((savingsBdt / referenceAverage) * 100).toFixed(1))

  const insertRow = {
    product_id: payload.productId,
    shop_id: payload.shopId,
    reported_price: reportedPrice,
    reference_average: referenceAverage,
    discount_pct: discountPct,
    savings_bdt: savingsBdt,
    status: 'approved',
    verified: Boolean(payload.verified),
    expires_at: payload.expiresAt ? new Date(payload.expiresAt).toISOString() : null,
    notes: String(payload.notes ?? '').trim() || null,
    reviewed_by: actor?.id ?? null,
    reviewed_at: new Date().toISOString(),
  }

  const { data, error } = await client.from('deals').insert(insertRow).select().single()
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'CREATE_DEAL',
    entityType: 'deal',
    entityId: data.id,
    summary: `Created deal ৳${reportedPrice.toLocaleString('en-BD')} (${discountPct}% off)`,
    afterData: data,
  })
  return { data, error: null }
}

export async function reviewAdminDeal(
  deal,
  { decision, verified, expiresAt, notes },
  actor,
  client = supabase
) {
  if (!client) return { data: null, error: supabaseConfigError }
  if (!['approved', 'rejected'].includes(decision)) {
    return { data: null, error: 'Decision must be approved or rejected.' }
  }

  const safeVerified = decision === 'approved' && deal.sourceVerified === true && Boolean(verified)

  const upsertRow = {
    product_id: deal.product_id,
    shop_id: deal.shop_id,
    price_report_id: deal.price_report_id || null,
    reported_price: deal.reported_price,
    reference_average: deal.reference_average,
    discount_pct: deal.discount_pct,
    savings_bdt: deal.savings_bdt,
    status: decision,
    verified: safeVerified,
    expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
    notes: notes ?? null,
    reviewed_by: actor?.id ?? null,
    reviewed_at: new Date().toISOString(),
  }

  const isExistingUuid = /^[0-9a-f-]{36}$/i.test(String(deal.id))
  const op = isExistingUuid
    ? client.from('deals').update(upsertRow).eq('id', deal.id).select().single()
    : client.from('deals').insert(upsertRow).select().single()

  const { data, error } = await op
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: decision === 'approved' ? 'APPROVE_DEAL' : 'REJECT_DEAL',
    entityType: 'deal',
    entityId: data.id,
    summary: `${decision} deal (${deal.discount_pct}% off, verified=${safeVerified})`,
    afterData: data,
  })
  return { data, error: null }
}

export async function deleteAdminDeal(dealId, actor, client = supabase) {
  if (!client) return { error: supabaseConfigError }
  const { error } = await client.from('deals').delete().eq('id', dealId)
  if (error) return { error: error.message }
  await logSupabaseAudit(client, actor, {
    action: 'DELETE_DEAL',
    entityType: 'deal',
    entityId: dealId,
    summary: `Deleted deal ${dealId}`,
  })
  return { error: null }
}

// ─── 8. USER SUBMISSIONS MODERATION ──────────────────────────────────────────
export async function listUserSubmissions(statusFilter = 'pending', client = supabase) {
  if (!client) return { data: [], error: supabaseConfigError }

  let query = client
    .from('price_reports')
    .select(
      '*, products(name, model, category), shops(name, short_name), submitter:profiles!price_reports_submitted_by_fkey(email, full_name)'
    )
    .order('created_at', { ascending: false })

  if (statusFilter === 'flagged') {
    query = query.eq('flagged', true)
  } else if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }

  const { data, error } = await query
  return { data: data ?? [], error: error?.message ?? null }
}

export async function moderateSubmission(
  { reportId, decision, verified = false, flagged = false, reason = '' },
  actor,
  client = supabase
) {
  if (!client) return { data: null, error: supabaseConfigError }
  if (!['approved', 'rejected', 'flagged'].includes(decision)) {
    return { data: null, error: 'Invalid moderation action.' }
  }

  const isApprove = decision === 'approved'
  const isFlag = decision === 'flagged' || flagged
  const safeStatus = decision === 'flagged' ? 'pending' : decision
  const safeVerified = isApprove && Boolean(verified)

  const patch = {
    status: safeStatus,
    verified: safeVerified,
    flagged: isFlag,
    flag_reason: isFlag ? reason || 'Flagged for verification' : null,
    rejection_reason: decision === 'rejected' ? reason || 'Rejected by administrator' : null,
    reviewed_by: actor?.id ?? null,
    reviewed_at: new Date().toISOString(),
  }

  const { data, error } = await client.from('price_reports').update(patch).eq('id', reportId).select().single()
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: `SUBMISSION_${decision.toUpperCase()}`,
    entityType: 'price_report',
    entityId: reportId,
    summary: `Submission marked ${decision} (verified=${safeVerified})`,
    reason: reason || null,
    afterData: data,
  })
  return { data, error: null }
}

// ─── 9. MARKET ANALYSIS VIEW DATA ────────────────────────────────────────────
export async function getAdminMarketAnalysis(client = supabase) {
  const { data: products, error } = await listAdminProducts(client)
  if (error) return { products: [], insufficientProducts: [], error }

  return {
    products,
    insufficientProducts: products.filter(p => p.insufficientHistory),
    error: null,
  }
}

// ─── 10. USER MANAGEMENT ─────────────────────────────────────────────────────
export async function listAdminUsers(client = supabase) {
  if (!client) return { data: [], error: supabaseConfigError }
  const { data, error } = await client
    .from('profiles')
    .select('id, email, full_name, role, created_at, updated_at')
    .order('created_at', { ascending: false })
  return { data: data ?? [], error: error?.message ?? null }
}

export async function updateAdminUserRole({ targetUserId, nextRole }, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  if (!['user', 'admin'].includes(nextRole)) {
    return { data: null, error: 'Role must be user or admin.' }
  }
  if (actor?.id && actor.id === targetUserId) {
    return { data: null, error: 'You cannot change your own role from the Admin Panel.' }
  }

  const { data, error } = await client
    .from('profiles')
    .update({ role: nextRole })
    .eq('id', targetUserId)
    .select()
    .single()

  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'UPDATE_USER_ROLE',
    entityType: 'profile',
    entityId: targetUserId,
    summary: `Updated role for ${data.email} to ${nextRole}`,
    afterData: { role: nextRole },
  })
  return { data, error: null }
}

// ─── 11. SETTINGS ────────────────────────────────────────────────────────────
export async function getAdminSettings(client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  const { data, error } = await client
    .from('app_settings')
    .select('value')
    .eq('key', 'market_config')
    .maybeSingle()

  return {
    data: data?.value ?? {
      exceptionalDealThresholdPct: 10,
      minForecastObservations: 5,
      goodBuyDeviationPct: -2.5,
      highPriceDeviationPct: 2.5,
      requireEvidenceForApproval: false,
      siteNotice: '',
    },
    error: error?.message ?? null,
  }
}

export async function updateAdminSettings(nextSettings, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }

  const { data, error } = await client
    .from('app_settings')
    .upsert({
      key: 'market_config',
      value: nextSettings,
      updated_by: actor?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single()

  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'UPDATE_SETTINGS',
    entityType: 'settings',
    entityId: 'market_config',
    summary: 'Updated market configuration settings',
    afterData: nextSettings,
  })
  return { data: data?.value ?? nextSettings, error: null }
}

// ─── 12. AI PRICE COLLECTOR (DEMO) CONFIGURATION ─────────────────────────────
export async function getAiCollectorConfig(defaults, client = supabase) {
  if (!client) return { data: defaults, error: supabaseConfigError }
  const { data, error } = await client
    .from('app_settings')
    .select('value, updated_at')
    .eq('key', 'ai_collector_config')
    .maybeSingle()
  return {
    data: { ...defaults, ...(data?.value ?? {}) },
    updatedAt: data?.updated_at ?? null,
    error: error?.message ?? null,
  }
}

export async function saveAiCollectorConfig(nextConfig, actor, client = supabase) {
  if (!client) return { data: null, error: supabaseConfigError }
  const { data, error } = await client
    .from('app_settings')
    .upsert({
      key: 'ai_collector_config',
      value: nextConfig,
      updated_by: actor?.id ?? null,
      updated_at: new Date().toISOString(),
    })
    .select()
    .single()
  if (error) return { data: null, error: error.message }

  await logSupabaseAudit(client, actor, {
    action: 'UPDATE_AI_COLLECTOR',
    entityType: 'settings',
    entityId: 'ai_collector_config',
    summary: `AI collector ${nextConfig.enabled ? 'enabled' : 'disabled'} (interval ${nextConfig.intervalMinutes} min, ${nextConfig.provider})`,
    afterData: nextConfig,
  })
  return { data: data?.value ?? nextConfig, error: null }
}
