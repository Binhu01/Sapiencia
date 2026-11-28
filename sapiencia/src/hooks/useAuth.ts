import { useState, useEffect, useCallback } from 'react'
import type { User, Session } from '@supabase/supabase-js'
import { supabase, isSupabaseConfigured } from '../services/supabase'

export interface AuthState {
  user: User | null
  session: Session | null
  status: 'loading' | 'authenticated' | 'unauthenticated'
  signInWithGoogle: () => Promise<void>
  signInWithGithub: () => Promise<void>
  signOut: () => Promise<void>
}

/**
 * Hook de autenticação com Supabase.
 * Se Supabase não estiver configurado, retorna sempre 'unauthenticated'.
 */
export function useAuth(): AuthState {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<'loading' | 'authenticated' | 'unauthenticated'>('loading')

  useEffect(() => {
    if (!isSupabaseConfigured()) {
      setStatus('unauthenticated')
      return
    }

    // Checar sessão existente ao carregar
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      setStatus(session ? 'authenticated' : 'unauthenticated')
    })

    // Escutar mudanças de auth (login, logout, token refresh)
    const { data: { subscription } } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        setSession(session)
        setUser(session?.user ?? null)
        setStatus(session ? 'authenticated' : 'unauthenticated')
      }
    )

    return () => subscription.unsubscribe()
  }, [])

  const signInWithGoogle = useCallback(async () => {
    if (!isSupabaseConfigured()) return
    // Força redirecionamento explícito para o Sapiência (não depende do Site URL do Supabase)
    const redirectUrl = `${window.location.protocol}//${window.location.host}`
    await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: redirectUrl },
    })
  }, [])

  const signInWithGithub = useCallback(async () => {
    if (!isSupabaseConfigured()) return
    const redirectUrl = `${window.location.protocol}//${window.location.host}`
    await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: redirectUrl },
    })
  }, [])

  const signOut = useCallback(async () => {
    if (!isSupabaseConfigured()) return
    await supabase.auth.signOut()
  }, [])

  return { user, session, status, signInWithGoogle, signInWithGithub, signOut }
}