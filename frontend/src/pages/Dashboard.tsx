import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { useWorkspace } from '../context/WorkspaceContext'

// =====================================================================
// Phase 1 dashboard. All metrics are placeholders (₹0) until the
// underlying ledger / voucher tables and posting engine land in Phase 2.
// The layout, click-through routes and chart wiring are real, so the
// only thing that changes in Phase 2 is data plumbing.
// =====================================================================

type CardProps = {
  label: string
  value: string
  hint: string
  to: string
  tone?: 'accent' | 'success' | 'warning' | 'danger'
}

const TONE_STYLES: Record<NonNullable<CardProps['tone']>, string> = {
  accent: 'border-brand-accent/40 hover:border-brand-accent',
  success: 'border-emerald-500/30 hover:border-emerald-400',
  warning: 'border-amber-500/30 hover:border-amber-400',
  danger: 'border-red-500/30 hover:border-red-400',
}

function StatCard({ label, value, hint, to, tone = 'accent' }: CardProps) {
  return (
    <Link
      to={to}
      className={`group flex flex-col gap-2 rounded-xl border bg-brand-panel p-5 transition ${TONE_STYLES[tone]}`}
    >
      <span className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
        {label}
      </span>
      <span className="text-2xl font-semibold text-slate-100">{value}</span>
      <span className="text-xs text-slate-500">{hint}</span>
    </Link>
  )
}

type QuickActionProps = { to: string; label: string }
function QuickAction({ to, label }: QuickActionProps) {
  return (
    <Link
      to={to}
      className="rounded-lg border border-brand-border bg-[#0b1220] px-4 py-2 text-sm font-medium text-slate-200 transition hover:border-brand-accent hover:text-brand-accent"
    >
      {label}
    </Link>
  )
}

const CHART_TOOLTIP_STYLE: React.CSSProperties = {
  background: '#0b1220',
  border: '1px solid #1f2937',
  borderRadius: 8,
  fontSize: 12,
  color: '#e2e8f0',
}

export default function Dashboard() {
  const { activeMembership } = useWorkspace()
  const activeFirm = activeMembership?.firm ?? null

  // Empty chart data — when Phase 2 lands, this is the only line that
  // changes (replace with a real query against vouchers/ledgers).
  const salesPurchaseData = useMemo(() => [], [])
  const cashFlowData = useMemo(() => [], [])
  const hasTransactions = false

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-accent/80">
            Dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold text-slate-100">
            {activeFirm?.name ?? 'Your workspace'}
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Snapshot of today's activity. Click any card to drill into the
            related vouchers.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <QuickAction to="/vouchers/new-sale" label="+ Sale" />
          <QuickAction to="/vouchers/new-purchase" label="+ Purchase" />
          <QuickAction to="/vouchers/new-receipt" label="+ Receipt" />
          <QuickAction to="/vouchers/new-payment" label="+ Payment" />
        </div>
      </header>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Today's Sales"
          value="₹0"
          hint="Sum of Sale vouchers dated today"
          to="/vouchers?type=sale&date=today"
          tone="accent"
        />
        <StatCard
          label="Cash Balance"
          value="₹0"
          hint="Cash + Bank ledgers (Receipts − Payments + Contra)"
          to="/masters/ledgers?group=cash"
          tone="success"
        />
        <StatCard
          label="Outstanding Receivable"
          value="₹0"
          hint="Sales − Receipts across customer ledgers"
          to="/vouchers?type=sale&status=unpaid"
          tone="warning"
        />
        <StatCard
          label="GST Due"
          value="₹0"
          hint="GST Collected − GST Paid (CGST + SGST + IGST)"
          to="/reports/profit-loss"
          tone="danger"
        />
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-brand-border bg-brand-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
              Sales vs Purchase
            </h2>
            <span className="text-xs text-slate-500">Last 6 months</span>
          </div>
          <div className="relative h-64">
            {!hasTransactions ? (
              <div className="absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <p className="text-sm text-slate-400">No transactions yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Create a Sale or Purchase voucher to populate this chart.
                  </p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesPurchaseData}>
                  <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                  <XAxis dataKey="month" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Bar dataKey="sales" fill="#c9a84c" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="purchase" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-brand-border bg-brand-panel p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
              Cash Flow
            </h2>
            <span className="text-xs text-slate-500">Receipts − Payments</span>
          </div>
          <div className="relative h-64">
            {!hasTransactions ? (
              <div className="absolute inset-0 grid place-items-center">
                <div className="text-center">
                  <p className="text-sm text-slate-400">No transactions yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Record a Receipt or Payment voucher to see the trend.
                  </p>
                </div>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={cashFlowData}>
                  <CartesianGrid stroke="#1f2937" strokeDasharray="3 3" />
                  <XAxis dataKey="date" stroke="#64748b" fontSize={11} />
                  <YAxis stroke="#64748b" fontSize={11} />
                  <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                  <Line
                    type="monotone"
                    dataKey="net"
                    stroke="#10b981"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-brand-border bg-brand-panel">
        <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-300">
            Recent Transactions
          </h2>
          <Link
            to="/vouchers"
            className="text-xs text-brand-accent hover:underline"
          >
            View all →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-[#0b1220] text-[10px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-2 font-semibold">Date</th>
                <th className="px-4 py-2 font-semibold">Voucher #</th>
                <th className="px-4 py-2 font-semibold">Type</th>
                <th className="px-4 py-2 font-semibold">Party / Ledger</th>
                <th className="px-4 py-2 text-right font-semibold">Amount</th>
                <th className="px-4 py-2 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td
                  colSpan={6}
                  className="px-4 py-10 text-center text-sm text-slate-400"
                >
                  No transactions yet. Use the quick-action buttons above to
                  create your first voucher.
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
