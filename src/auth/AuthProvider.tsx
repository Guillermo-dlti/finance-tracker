import type { Session } from '@supabase/supabase-js'
import { useEffect, useState, type ReactNode } from 'react'
import { queryClient } from '../lib/queryClient'
import { supabase } from '../lib/supabase'
import { AuthContext } from './authContext'
import { ACTIVE_CARD_KEY } from '../features/home/useActiveCard'
import { clearBalancePrivacy } from '../features/privacy/balancePrivacy'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let active = true

    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      setSession(data.session)
      setLoading(false)
    })

    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      // Drop cached data from the previous user.
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
        localStorage.removeItem('lastAccountId')
        localStorage.removeItem(ACTIVE_CARD_KEY)
        clearBalancePrivacy()
      }
      setSession(newSession)
      setLoading(false)
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider value={{ session, loading }}>
      {children}
    </AuthContext.Provider>
  )
}
