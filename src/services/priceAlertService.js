/**
 * User Price Alerts Service backed strictly by Supabase `price_alerts` table (RLS-scoped).
 */

import { supabase, supabaseConfigError as configError } from '../lib/supabaseClient.js'

const supabaseConfigError = configError || 'Supabase client is not available.'
import { validatePriceAlertInput } from '../utils/validation.js'

export async function fetchPriceAlerts(userId, client = supabase) {
  if (!client) {
    return { data: [], error: supabaseConfigError }
  }
  if (!userId) {
    return { data: [], error: null }
  }

  const { data, error } = await client
    .from('price_alerts')
    .select('id, product_id, target_price, is_active, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (error) {
    return { data: [], error: error.message }
  }

  const normalized = (data ?? []).map(row => ({
    id: row.id,
    productId: row.product_id,
    targetPrice: row.target_price,
    active: row.is_active !== false,
    createdAt: row.created_at,
  }))

  return { data: normalized, error: null }
}

export async function createPriceAlert({ productId, targetPrice, userId }, client = supabase) {
  const check = validatePriceAlertInput({ productId, targetPrice })
  if (!check.valid) {
    return { data: null, error: Object.values(check.errors)[0] || 'Invalid alert values.' }
  }

  if (!client) {
    return { data: null, error: supabaseConfigError }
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
  }
}

export async function togglePriceAlert({ alertId, isActive, userId }, client = supabase) {
  if (!client) {
    return { error: supabaseConfigError }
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
  if (!client) {
    return { error: supabaseConfigError }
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
