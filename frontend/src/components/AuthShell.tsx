import type { ReactNode } from 'react'

type AuthShellProps = {
  title: string
  subtitle?: ReactNode
  children: ReactNode
  footer?: ReactNode
}

export default function AuthShell({ title, subtitle, children, footer }: AuthShellProps) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-brand-bg">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 80% -10%, rgba(201,168,76,0.18), transparent 40%), radial-gradient(circle at 10% 110%, rgba(201,168,76,0.10), transparent 45%)',
        }}
      />
      <div className="relative grid min-h-screen place-items-center px-4 py-10">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-center gap-2 text-center">
            <span className="text-sm uppercase tracking-[0.3em] text-brand-accent/80">
              Audit Local
            </span>
          </div>
          <div className="rounded-2xl border border-brand-border bg-gradient-to-b from-[#111827]/95 to-[#0b111f]/95 p-7 shadow-[0_20px_44px_rgba(0,0,0,0.45)] backdrop-blur">
            <h1 className="text-2xl font-semibold text-slate-100">{title}</h1>
            {subtitle && (
              <p className="mt-2 text-sm leading-relaxed text-slate-400">{subtitle}</p>
            )}
            <div className="mt-6">{children}</div>
          </div>
          {footer && (
            <p className="mt-5 text-center text-sm text-slate-400">{footer}</p>
          )}
        </div>
      </div>
    </div>
  )
}
