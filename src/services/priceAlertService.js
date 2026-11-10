/**
 * User Price Alerts Service.
 * Uses Supabase `price_alerts` table (RLS-scoped to `auth.uid()`) when configured,
 * or falls back to `localStorage` in Demo Mode.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'
import { validatePriceAlertInput } from '../utils/validation.js'

const DEMO_ALERTS_KEY = 'pcpulse_price_alerts'

function loadLocalAlerts() {
  try {
    return JSON.parse(localStorage.getItem(DEMO_ALERTS_KEY) ?? '[]')
  } catch {
    return []
  }
}

function saveLocalAlerts(items) {
  try {
    localStorage.setItem(DEMO_ALERTS_KEY, JSON.stringify(items))
  } catch {
    // ignore storage errors
  }
}

export async function fetchPriceAlerts(userId, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const items = loadLocalAlerts().map(a => ({
      id: a.id,
      productId: a.productId,
      targetPrice: a.targetPrice,
      active: a.active !== false,
      createdAt: a.createdAt,
    }))
    return { data: items, isDemo: true, error: null }
  }

  if (!userId) {
    return { data: [], isDemo: false, error: null }
  }

  const { data, error } = await client
    .from('price_alerts')
    .select('id, product_id, target_price, is_active, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    return { data: [], isDemo: false, error: error.message }
  }

  const normalized = (data ?? []).map(row => ({
    id: row.id,
    productId: row.product_id,
    targetPrice: row.target_price,
    active: row.is_active !== false,
    createdAt: row.created_at,
  }))

  return { data: normalized, isDemo: false, error: null }
}

export async function createPriceAlert({ productId, targetPrice, userId }, client = supabase) {
  const check = validatePriceAlertInput({ productId, targetPrice })
  if (!check.valid) {
    return { data: null, error: Object.values(check.errors)[0] || 'Invalid alert values.' }
  }

  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const existing = loadLocalAlerts()
    if (existing.some(a => a.productId === check.sanitized.productId)) {
      return { data: null, error: 'An alert already exists for this product.' }
    }
    const created = {
      id: Date.now().toString(),
      productId: check.sanitized.productId,
      targetPrice: check.sanitized.targetPrice,
      active: true,
      createdAt: new Date().toISOString(),
    }
    saveLocalAlerts([created, ...existing])
    return { data: created, error: null, isDemo: true }
  }

  if (!userId) {
    return { data: null, error: 'Please sign in to save price alerts to your account.' }
  }

  const { data, error } = await client
    .from('price_alerts')
    .insert({
      user_id: userId,
      product_id: check.sanitized.productId,
      target_price: check.sanitized.targetPrice,
      is_active: true,
    })
    .select('id, product_id, target_price, is_active, created_at')
    .single()

  if (error) {
    return {
      data: null,
      error:
        error.code === '23505'
          ? 'You already have a price alert for this product.'
          : error.message || 'Could not save alert.',
    }
  }

  return {
    data: {
      id: data.id,
      productId: data.product_id,
      targetPrice: data.target_price,
      active: data.is_active,
      createdAt: data.created_at,
    },
    error: null,
    isDemo: false,
  }
}

export async function togglePriceAlert({ alertId, isActive, userId }, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const updated = loadLocalAlerts().map(a =>
      a.id === alertId ? { ...a, active: isActive } : a
    )
    saveLocalAlerts(updated)
    return { error: null }
  }

  if (!userId) {
    return { error: 'Authentication required.' }
  }

  const { error } = await client
    .from('price_alerts')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', alertId)
    .eq('user_id', userId)

  return { error: error ? error.message : null }
}

export async function deletePriceAlert({ alertId, userId }, client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    const updated = loadLocalAlerts().filter(a => a.id !== alertId)
    saveLocalAlerts(updated)
    return { error: null }
  }

  if (!userId) {
    return { error: 'Authentication required.' }
  }

  const { error } = await client
    .from('price_alerts')
    .delete()
    .eq('id', alertId)
    .eq('user_id', userId)

  return { error: error ? error.message : null }
}
