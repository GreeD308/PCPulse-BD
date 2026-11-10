import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env?.VITE_SUPABASE_URL?.trim() ?? ''
const supabaseAnonKey = import.meta.env?.VITE_SUPABASE_ANON_KEY?.trim() ?? ''

const isPlaceholder = val =>
  !val ||
  val.includes('your-project-id') ||
  val.includes('your-public-anon') ||
  val.includes('your-supabase')

/**
 * True only when valid non-placeholder Supabase environment variables are present.
 * When false, the application transparently operates in Demo Mode using local mock data.
 */
export const isSupabaseConfigured =
  Boolean(supabaseUrl && supabaseAnonKey) &&
  !isPlaceholder(supabaseUrl) &&
  !isPlaceholder(supabaseAnonKey) &&
  /^https?:\/\//i.test(supabaseUrl)

export const supabase = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
      },
    })
  : null
