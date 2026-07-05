import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { useAuth, type Membership } from './AuthContext'

type WorkspaceContextValue = {
  activeMembershipId: string
  setActiveMembershipId: (id: string) => void
  activeMembership: Membership | null
  isAdmin: boolean
}

const WorkspaceContext = createContext<WorkspaceContextValue | undefined>(undefined)

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const { memberships } = useAuth()
  const [activeMembershipId, setActiveMembershipId] = useState('')

  useEffect(() => {
    if (memberships.length === 0) {
      setActiveMembershipId('')
      return
    }
    setActiveMembershipId((current) => {
      if (current && memberships.some((m) => m.id === current)) return current
      return memberships[0].id
    })
  }, [memberships])

  const value = useMemo<WorkspaceContextValue>(() => {
    const activeMembership =
      memberships.find((m) => m.id === activeMembershipId) ?? null
    const role = activeMembership?.role ?? null
    return {
      activeMembershipId,
      setActiveMembershipId,
      activeMembership,
      isAdmin: role === 'owner' || role === 'admin',
    }
  }, [activeMembershipId, memberships])

  return (
    <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>
  )
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext)
  if (!ctx) {
    throw new Error('useWorkspace must be used inside <WorkspaceProvider>')
  }
  return ctx
}
