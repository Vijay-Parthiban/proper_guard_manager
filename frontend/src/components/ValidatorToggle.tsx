type ValidatorToggleProps = {
  name: string
  enabled: boolean
  onChange: (enabled: boolean) => void
}

export const ValidatorToggle = ({ name, enabled, onChange }: ValidatorToggleProps) => {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-line bg-surface-0/60 px-3 py-2 transition-colors hover:border-line-bright">
      <span className="font-medium text-ink">{name}</span>
      <button
        type="button"
        role="switch"
        aria-checked={enabled}
        tabIndex={0}
        onClick={() => onChange(!enabled)}
        onKeyDown={(e) => {
          if (e.key === " " || e.key === "Enter") {
            e.preventDefault()
            onChange(!enabled)
          }
        }}
        className={`relative h-7 w-12 shrink-0 rounded-full border transition-colors duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/50 ${
          enabled ? "border-brand/80 bg-brand/25" : "border-line bg-surface-2"
        }`}
      >
        <span
          className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full shadow-md transition-transform duration-300 ${
            enabled ? "translate-x-5 bg-brand" : "translate-x-0 bg-ink-muted"
          }`}
          aria-hidden
        />
      </button>
    </label>
  )
}
