import { useState, useEffect, useCallback } from 'react'
import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabaseClient'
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
  const [passwordRecoveryMode, setPasswordRecoveryMode] = useState(false)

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
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return
      if (event === 'PASSWORD_RECOVERY') {
        setPasswordRecoveryMode(true)
      } else if (event === 'SIGNED_OUT') {
        setPasswordRecoveryMode(false)
      }
      syncSession(nextSession)
    })

    return () => {
      mounted = false
      subscription?.unsubscribe()
    }
  }, [syncSession])

  const getRedirectUrl = (path = '/auth') => {
    if (typeof window === 'undefined') return undefined
    return `${window.location.origin}${path}`
  }

  const signIn = async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error(supabaseConfigError || 'Supabase is not configured.'),
      }
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    return { data, error }
  }

  /**
   * Dedicated Admin Sign-In: verifies server-side `profiles.role === 'admin'`.
   * Immediately signs out and rejects standard non-admin accounts.
   */
  const adminSignIn = async ({ email, password }) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error(supabaseConfigError || 'Supabase is not configured.'),
      }
    }
    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    })
    if (error) return { data: null, error }

    const serverProfile = await loadServerProfile(data.user?.id)
    if (!serverProfile || serverProfile.role !== 'admin') {
      await supabase.auth.signOut()
      setSession(null)
      setUser(null)
      setProfile(null)
      return {
        data: null,
        error: new Error('Access Denied: Only authorized admin accounts may sign in to the Admin Panel.'),
      }
    }

    setProfile(serverProfile)
    return { data, error: null }
  }

  const signUp = async ({ email, password, fullName }) => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error(supabaseConfigError || 'Supabase is not configured.'),
      }
    }
    // Role is NEVER passed from client; DB trigger always sets role = 'user'
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: getRedirectUrl('/auth'),
        data: {
          full_name: fullName?.trim() ?? '',
        },
      },
    })
    return { data, error }
  }

  const requestPasswordReset = async email => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error(supabaseConfigError || 'Supabase is not configured.'),
      }
    }
    const { data, error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: getRedirectUrl('/auth'),
    })
    return { data, error }
  }

  const updateUserPassword = async newPassword => {
    if (!isSupabaseConfigured || !supabase) {
      return {
        data: null,
        error: new Error(supabaseConfigError || 'Supabase is not configured.'),
      }
    }
    const { data, error } = await supabase.auth.updateUser({
      password: newPassword,
    })
    if (!error) {
      setPasswordRecoveryMode(false)
    }
    return { data, error }
  }

  const updateUserProfile = async ({ fullName }) => {
    if (!isSupabaseConfigured || !supabase || !user?.id) {
      return {
        data: null,
        error: new Error('You must be signed in to update your profile.'),
      }
    }
    const cleanName = fullName?.trim() ?? ''
    const { data, error } = await supabase
      .from('profiles')
      .update({ full_name: cleanName })
      .eq('id', user.id)
      .select('id, email, full_name, role, created_at')
      .single()

    if (!error && data) {
      setProfile(data)
    }
    return { data, error }
  }

  const signOut = async () => {
    setPasswordRecoveryMode(false)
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

  const isServerAdmin = isSupabaseConfigured && Boolean(user) && profile?.role === 'admin'

  const value = {
    isSupabaseConfigured,
    supabaseConfigError,
    session,
    user,
    profile,
    isAuthenticated: Boolean(user),
    isAdmin: isServerAdmin,
    canAccessAdmin: isServerAdmin,
    passwordRecoveryMode,
    loading,
    signIn,
    adminSignIn,
    signUp,
    requestPasswordReset,
    updateUserPassword,
    updateUserProfile,
    signOut,
    refreshProfile,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
