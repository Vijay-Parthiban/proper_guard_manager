type ValidatorToggleProps = {
  name: string
  enabled: boolean
  onChange: (enabled: boolean) => void
}

export const ValidatorToggle = ({ name, enabled, onChange }: ValidatorToggleProps) => {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={enabled}
        onChange={(e) => onChange(e.target.checked)}
        className="rounded border-slate-600"
      />
      <span className="text-sm">{name}</span>
    </label>
  )
}
