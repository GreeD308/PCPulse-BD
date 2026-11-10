import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured } from '../lib/supabaseClient'
import { AuthContext } from './authContextDef'

/**
 * Fetch the authoritative user profile from public.profiles.
 * Never trusts client metadata or localStorage for user roles.
 */
async function loadServerProfile(userId) {
  if (!supabase || !userId) return null
  const { data, error } = await supabase
    .from('profiles')
    .select('id, email, full_name, role, created_at')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.warn('Unable to load user profile:', error.message)
    return null
  }
  return data
}

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)

  const syncSession = useCallback(async nextSession => {
    setSession(nextSession)
    const nextUser = nextSession?.user ?? null
    setUser(nextUser)

    if (nextUser) {
      const serverProfile = await loadServerProfile(nextUser.id)
      setProfile(serverProfile)
    } else {
      setProfile(null)
    }
    setLoading(false)
  }, [])

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      return undefined
    }

    let mounted = true

    supabase.auth.getSession().then(({ data }) => {
      if (mounted) {
        syncSession(data?.session ?? null)
      }
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (mounted) {
        syncSession(nextSession)
      }
    })

    return () => {
      mounted = false
      subscription?.unsubscribe()
    }
  }, [syncSession])

  const signIn = async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error('Supabase is not configured. Running in Demo Mode.'),
      }
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    return { data, error }
  }

  const signUp = async ({ email, password, fullName }) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error('Supabase is not configured. Running in Demo Mode.'),
      }
    }
    // Note: role is NEVER passed from client; DB trigger always sets role = 'user'
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: {
          full_name: fullName?.trim() ?? '',
        },
      },
    })
    return { data, error }
  }

  const signOut = async () => {
    if (!isSupabaseConfigured || !supabase) return { error: null }
    const { error } = await supabase.auth.signOut()
    if (!error) {
      setSession(null)
      setUser(null)
      setProfile(null)
    }
    return { error }
  }

  const refreshProfile = async () => {
    if (!user?.id) return null
    const fresh = await loadServerProfile(user.id)
    setProfile(fresh)
    return fresh
  }

  const value = {
    isSupabaseConfigured,
    isDemoMode: !isSupabaseConfigured,
    session,
    user,
    profile,
    isAuthenticated: Boolean(user),
    // Server-verified role ONLY; never inferred from client state or metadata
    isAdmin: profile?.role === 'admin',
    loading,
    signIn,
    signUp,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
