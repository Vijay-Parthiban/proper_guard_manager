type ConfusionMatrixProps = {
  matrix: { tp: number; tn: number; fp: number; fn: number } | null | undefined
}

export const ConfusionMatrix = ({ matrix }: ConfusionMatrixProps) => {
  if (!matrix) {
    return <p className="text-ink-muted text-sm">No confusion matrix</p>
  }
  return (
    <div className="pg-card inline-grid grid-cols-2 gap-x-8 gap-y-3 p-5 text-sm font-mono">
      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">TP</div>
      <div className="text-aegean font-semibold tabular-nums">{matrix.tp}</div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">TN</div>
      <div className="text-aegean font-semibold tabular-nums">{matrix.tn}</div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">FP</div>
      <div className="text-aegean font-semibold tabular-nums">{matrix.fp}</div>
      <div className="font-mono text-[10px] uppercase tracking-wider text-ink-muted">FN</div>
      <div className="text-aegean font-semibold tabular-nums">{matrix.fn}</div>
    </div>
  )
}
