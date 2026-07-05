import { Outlet } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useWorkspace } from '../context/WorkspaceContext'
import Sidebar from './Sidebar'

const ROLE_LABEL: Record<string, string> = {
  owner: 'Owner',
  admin: 'Admin',
  employee: 'Employee',
}

export default function AppShell() {
  const { user, memberships, signOut } = useAuth()
  const { activeMembership, activeMembershipId, setActiveMembershipId } =
    useWorkspace()
  const activeFirm = activeMembership?.firm ?? null
  const role = activeMembership?.role ?? null
  const showSwitcher = memberships.length > 1

  return (
    <div className="flex h-screen overflow-hidden bg-brand-bg text-slate-100">
      <Sidebar />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <header className="z-10 shrink-0 border-b border-brand-border bg-brand-bg/85 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              {showSwitcher ? (
                <select
                  className="rounded-md border border-brand-border bg-[#0b1220] px-2.5 py-1.5 text-sm text-slate-100 outline-none focus:border-brand-accent"
                  value={activeMembershipId}
                  onChange={(e) => setActiveMembershipId(e.target.value)}
                >
                  {memberships.map((membership) => (
                    <option key={membership.id} value={membership.id}>
                      {membership.firm?.name ?? 'Untitled workspace'}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-sm font-semibold text-slate-100">
                  {activeFirm?.name ?? 'Workspace'}
                </span>
              )}
              {role && (
                <span className="rounded-full border border-brand-accent/40 bg-brand-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-brand-accent">
                  {ROLE_LABEL[role] ?? role}
                </span>
              )}
              {activeFirm?.workspace_type && (
                <span className="hidden rounded-full border border-brand-border bg-[#0b1220] px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-slate-400 sm:inline-block">
                  {activeFirm.workspace_type}
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-slate-400 sm:inline">
                {user?.email}
              </span>
              <button
                type="button"
                onClick={() => void signOut()}
                className="rounded-md border border-brand-border px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-brand-accent hover:text-brand-accent"
              >
                Sign out
              </button>
            </div>
          </div>
        </header>

        <main className="scrollbar-brand flex-1 overflow-y-auto px-4 py-6 sm:px-6 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
