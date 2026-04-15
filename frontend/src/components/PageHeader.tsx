import type { ReactNode } from "react"

type PageHeaderProps = {
  title: string
  subtitle?: ReactNode
  actions?: ReactNode
  eyebrow?: string
}

export const PageHeader = ({ title, subtitle, actions, eyebrow }: PageHeaderProps) => {
  return (
    <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between border-b border-line/80 pb-6 mb-8">
      <div className="space-y-1.5 min-w-0">
        {eyebrow ? (
          <p className="font-mono text-[11px] uppercase tracking-[0.2em] text-aegean/90">{eyebrow}</p>
        ) : null}
        <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-ink">{title}</h1>
        {subtitle ? <p className="text-sm text-ink-muted max-w-2xl leading-relaxed">{subtitle}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div> : null}
    </header>
  )
}
