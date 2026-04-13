type ConfusionMatrixProps = {
  matrix: { tp: number; tn: number; fp: number; fn: number } | null | undefined
}

export const ConfusionMatrix = ({ matrix }: ConfusionMatrixProps) => {
  if (!matrix) {
    return <p className="text-slate-500 text-sm">No confusion matrix</p>
  }
  return (
    <div className="grid grid-cols-2 gap-2 max-w-xs text-sm">
      <div className="font-medium text-slate-400">TP</div>
      <div>{matrix.tp}</div>
      <div className="font-medium text-slate-400">TN</div>
      <div>{matrix.tn}</div>
      <div className="font-medium text-slate-400">FP</div>
      <div>{matrix.fp}</div>
      <div className="font-medium text-slate-400">FN</div>
      <div>{matrix.fn}</div>
    </div>
  )
}
