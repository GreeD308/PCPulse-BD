/**
 * Administrator Moderation & Verification Service.
 *
 * Security notes:
 * - Authorization is strictly enforced by PostgreSQL RLS (`public.is_admin()`).
 * - Never permits Demo Mode admin overrides or client-trusted roles.
 */

import { supabase, isSupabaseConfigured } from '../lib/supabaseClient.js'

/**
 * Fetch submitted price reports for admin review queue.
 */
export async function fetchReportsForReview(statusFilter = 'pending', client = supabase) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return {
      data: [],
      error: 'Admin review requires a configured Supabase backend and a database-verified admin account.',
    }
  }

  let query = client
    .from('price_reports')
    .select(
      '*, products(name, model, category), shops(name, short_name), submitter:profiles!price_reports_submitted_by_fkey(email, full_name)'
    )
    .order('created_at', { ascending: false })

  if (statusFilter && statusFilter !== 'all') {
    query = query.eq('status', statusFilter)
  }

  const { data, error } = await query
  if (error) {
    return { data: [], error: error.message || 'Unable to load moderation queue.' }
  }

  return { data: data ?? [], error: null }
}

/**
 * Approve or reject a submitted price report.
 * Only approved reports can be marked `verified = true`.
 */
export async function reviewPriceReport(
  { reportId, decision, verified = false, rejectionReason = '', reviewerId },
  client = supabase
) {
  if (!client || (!isSupabaseConfigured && client === supabase)) {
    return { data: null, error: 'Supabase is not configured.' }
  }

  if (!reviewerId) {
    return { data: null, error: 'Administrator authentication is required.' }
  }

  if (!['approved', 'rejected'].includes(decision)) {
    return { data: null, error: 'Invalid review decision.' }
  }

  const isApproved = decision === 'approved'
  const cleanReason = String(rejectionReason ?? '').trim()

  if (!isApproved && cleanReason.length > 300) {
    return { data: null, error: 'Rejection reason must be 300 characters or fewer.' }
  }

  const patch = {
    status: decision,
    verified: isApproved ? Boolean(verified) : false,
    reviewed_by: reviewerId,
    reviewed_at: new Date().toISOString(),
    rejection_reason: isApproved ? null : cleanReason || 'Rejected by moderator.',
  }

  const { data, error } = await client
    .from('price_reports')
    .update(patch)
    .eq('id', reportId)
    .select()
    .single()

  if (error) {
    return {
      data: null,
      error: error.message || 'Permission denied or failed to update report.',
    }
  }

  return { data, error: null }
}
