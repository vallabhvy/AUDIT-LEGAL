import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'

export type WorkspaceType = 'solo' | 'team'
export type MembershipRole = 'owner' | 'admin' | 'employee'

export type Firm = {
  id: string
  name: string
  slug: string
  workspace_type: WorkspaceType
}

export type Membership = {
  id: string
  role: MembershipRole
  firm: Firm | null
}

type RawMembershipRow = {
  id: string
  role: MembershipRole
  firm: Firm[] | Firm | null
}

type AuthContextType = {
  user: User | null
  session: Session | null
  loading: boolean
  memberships: Membership[]
  membershipsLoading: boolean
  refreshMemberships: () => Promise<void>
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

function normalizeFirm(rawFirm: RawMembershipRow['firm']): Firm | null {
  if (!rawFirm) return null
  if (Array.isArray(rawFirm)) return rawFirm[0] ?? null
  return rawFirm
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [membershipsLoading, setMembershipsLoading] = useState(false)
  const userIdRef = useRef<string | null>(null)

  const fetchMemberships = useCallback(async (currentUserId: string | null) => {
    if (!currentUserId) {
      setMemberships([])
      setMembershipsLoading(false)
      return
    }

    setMembershipsLoading(true)
    const { data, error } = await supabase
      .from('firm_memberships')
      .select(`
        id,
        role,
        firm:firms (
          id,
          name,
          slug,
          workspace_type
        )
      `)

    if (error) {
      console.error('Failed to load memberships', error)
      setMemberships([])
    } else {
      const rows = (data ?? []) as RawMembershipRow[]
      setMemberships(
        rows.map((row) => ({
          id: row.id,
          role: row.role,
          firm: normalizeFirm(row.firm),
        }))
      )
    }
    setMembershipsLoading(false)
  }, [])

  const refreshMemberships = useCallback(async () => {
    await fetchMemberships(userIdRef.current)
  }, [fetchMemberships])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const nextSession = data.session
      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      userIdRef.current = nextSession?.user?.id ?? null
      setLoading(false)
      void fetchMemberships(nextSession?.user?.id ?? null)
    })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      const nextUserId = nextSession?.user?.id ?? null
      const previousUserId = userIdRef.current

      setSession(nextSession)
      setUser(nextSession?.user ?? null)
      setLoading(false)

      if (nextUserId !== previousUserId) {
        userIdRef.current = nextUserId
        void fetchMemberships(nextUserId)
      }
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [fetchMemberships])

  const signOut = async () => {
    await supabase.auth.signOut()
    setMemberships([])
    userIdRef.current = null
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        loading,
        memberships,
        membershipsLoading,
        refreshMemberships,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
