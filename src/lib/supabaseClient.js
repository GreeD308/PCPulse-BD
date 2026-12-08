import { createClient } from '@supabase/supabase-js'

const env = import.meta.env ?? {}

const supabaseUrl = String(env.VITE_SUPABASE_URL ?? '').trim()
const supabasePublicKey = String(
  env.VITE_SUPABASE_ANON_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    env.VITE_SUPABASE_PUBLISHABLE_DEFAULT_KEY ||
    ''
).trim()

const isPlaceholder = val =>
  !val ||
  val.includes('your-project-id') ||
  val.includes('YOUR-PROJECT-REF') ||
  val.includes('your-public-anon') ||
  val.includes('your-supabase')

/**
 * True only when valid non-placeholder Supabase URL and public key are configured.
 */
export const isSupabaseConfigured =
  Boolean(supabaseUrl && supabasePublicKey) &&
  !isPlaceholder(supabaseUrl) &&
  !isPlaceholder(supabasePublicKey) &&
  /^https?:\/\//i.test(supabaseUrl)

export const supabaseConfigError = isSupabaseConfigured
  ? null
  : 'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (or VITE_SUPABASE_PUBLISHABLE_KEY) in .env.local or Vercel Environment Variables.'

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabasePublicKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null
