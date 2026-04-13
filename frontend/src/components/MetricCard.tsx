type MetricCardProps = {
  title: string
  value: string | number | null | undefined
}

export const MetricCard = ({ title, value }: MetricCardProps) => {
  return (
    <div className="rounded-lg border border-slate-700 bg-slate-900/60 p-4">
      <div className="text-xs uppercase tracking-wide text-slate-500">{title}</div>
      <div className="mt-1 text-2xl font-semibold text-emerald-300">{value ?? "—"}</div>
    </div>
  )
}
