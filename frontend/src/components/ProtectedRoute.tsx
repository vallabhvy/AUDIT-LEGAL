import type { ReactElement } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

type ProtectedRouteProps = {
  children: ReactElement
}

export default function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-brand-bg text-sm text-slate-400">
        Loading...
      </div>
    )
  }

  if (!user) {
    const next = `${location.pathname}${location.search}`
    const target = `/login?next=${encodeURIComponent(next)}`
    return <Navigate to={target} replace />
  }

  return children
}
