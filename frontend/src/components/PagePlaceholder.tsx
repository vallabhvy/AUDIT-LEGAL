import type { ReactNode } from 'react'

type PagePlaceholderProps = {
  title: string
  description?: ReactNode
  /** Optional pill above the title, e.g. "Masters" or "Reports" */
  eyebrow?: string
  /** Custom call-to-action area shown inside the empty card */
  cta?: ReactNode
  /** Render below the empty card */
  children?: ReactNode
}

export default function PagePlaceholder({
  title,
  description,
  eyebrow,
  cta,
  children,
}: PagePlaceholderProps) {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        {eyebrow && (
          <p className="text-[10px] font-semibold uppercase tracking-[0.3em] text-brand-accent/80">
            {eyebrow}
          </p>
        )}
        <h1 className="mt-1 text-2xl font-semibold text-slate-100">{title}</h1>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-slate-400">{description}</p>
        )}
      </header>

      <div className="rounded-2xl border border-dashed border-brand-border bg-brand-panel/50 p-10 text-center">
        <p className="text-sm font-medium text-slate-200">Coming in the next phase</p>
        <p className="mx-auto mt-2 max-w-md text-xs text-slate-400">
          This module needs the underlying accounting tables and forms before it
          can hold real data. The shell route is wired up so the navigation
          works end-to-end.
        </p>
        {cta && <div className="mt-5 flex justify-center">{cta}</div>}
      </div>

      {children}
    </div>
  )
}
