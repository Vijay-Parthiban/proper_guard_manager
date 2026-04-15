type MetricCardProps = {
  title: string
  value: string | number | null | undefined
}

export const MetricCard = ({ title, value }: MetricCardProps) => {
  return (
    <div className="pg-card px-4 py-4 transition-transform duration-300 hover:-translate-y-0.5">
      <div className="font-mono text-[10px] uppercase tracking-[0.15em] text-ink-muted">{title}</div>
      <div className="mt-2 font-display text-2xl font-bold tabular-nums text-aegean">{value ?? "—"}</div>
    </div>
  )
}
