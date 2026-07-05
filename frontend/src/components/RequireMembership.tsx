import type { ReactElement } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

type RequireMembershipProps = {
  children: ReactElement
}

export default function RequireMembership({ children }: RequireMembershipProps) {
  const { memberships, membershipsLoading } = useAuth()
  const location = useLocation()

  if (membershipsLoading) {
    return (
      <div className="grid min-h-screen place-items-center bg-brand-bg text-sm text-slate-400">
        Loading workspaces...
      </div>
    )
  }

  if (memberships.length === 0) {
    const hasInviteToken = location.search.includes('token=')
    if (!hasInviteToken) {
      return <Navigate to="/onboarding" replace />
    }
  }

  return children
}
