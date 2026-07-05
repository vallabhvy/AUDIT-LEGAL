import { NavLink } from 'react-router-dom'

type NavItem = { to: string; label: string }
type NavSection = { heading: string; items: NavItem[] }

const SECTIONS: NavSection[] = [
  {
    heading: 'Main',
    items: [{ to: '/dashboard', label: 'Dashboard' }],
  },
  {
    heading: 'Masters',
    items: [
      { to: '/masters/ledgers', label: 'Ledgers' },
      { to: '/masters/ledger-groups', label: 'Ledger Groups' },
      { to: '/masters/stock-items', label: 'Stock Items' },
      { to: '/masters/godowns', label: 'Godowns' },
    ],
  },
  {
    heading: 'Vouchers',
    items: [
      { to: '/vouchers', label: 'All Vouchers' },
      { to: '/vouchers/new-sale', label: 'New Sale' },
      { to: '/vouchers/new-purchase', label: 'New Purchase' },
      { to: '/vouchers/new-payment', label: 'New Payment' },
      { to: '/vouchers/new-receipt', label: 'New Receipt' },
      { to: '/vouchers/new-journal', label: 'Journal' },
      { to: '/vouchers/new-contra', label: 'Contra' },
    ],
  },
  {
    heading: 'Reports',
    items: [
      { to: '/reports/trial-balance', label: 'Trial Balance' },
      { to: '/reports/balance-sheet', label: 'Balance Sheet' },
      { to: '/reports/profit-loss', label: 'Profit & Loss' },
    ],
  },
  {
    heading: 'Compliance',
    items: [
      { to: '/compliance/jobs', label: 'Compliance Jobs' },
      { to: '/compliance/notices', label: 'Notices' },
      { to: '/compliance/clients', label: 'Clients' },
    ],
  },
  {
    heading: 'Workspace',
    items: [
      { to: '/workspace/team', label: 'Team & Invites' },
      { to: '/workspace/settings', label: 'Settings' },
    ],
  },
]

export default function Sidebar() {
  return (
    <aside className="hidden h-full w-60 shrink-0 flex-col border-r border-brand-border bg-[#0b1220] md:flex">
      <div className="border-b border-brand-border px-5 py-4">
        <p className="text-xs uppercase tracking-[0.3em] text-brand-accent">Audit Local</p>
        <p className="mt-1 text-[10px] uppercase tracking-wider text-slate-500">
          Accounting & compliance
        </p>
      </div>

      <nav className="scrollbar-brand flex-1 overflow-y-auto px-2 py-4">
        {SECTIONS.map((section) => (
          <div key={section.heading} className="mb-5">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">
              {section.heading}
            </p>
            <ul className="mt-1 space-y-0.5">
              {section.items.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.to === '/vouchers'}
                    className={({ isActive }) =>
                      [
                        'flex items-center rounded-md px-3 py-1.5 text-sm transition',
                        isActive
                          ? 'bg-brand-accent/15 font-medium text-brand-accent'
                          : 'text-slate-300 hover:bg-white/5 hover:text-slate-100',
                      ].join(' ')
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-brand-border px-4 py-3 text-[11px] text-slate-500">
        v0.1 · Phase 1 shell
      </div>
    </aside>
  )
}
