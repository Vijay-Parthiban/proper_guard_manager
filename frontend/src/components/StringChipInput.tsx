import { type KeyboardEvent, useState } from "react"

type Props = {
  label: string
  hint?: string
  values: string[]
  onChange: (next: string[]) => void
  placeholder?: string
  /** If false, ignore duplicate entries (case-sensitive). Default true. */
  allowDuplicates?: boolean
}

const normalizeList = (v: unknown): string[] => {
  if (!Array.isArray(v)) {
    return []
  }
  return v.map((x) => String(x).trim()).filter(Boolean)
}

export const StringChipInput = ({
  label,
  hint,
  values,
  onChange,
  placeholder = "Type and press Enter",
  allowDuplicates = false,
}: Props) => {
  const [draft, setDraft] = useState("")
  const list = normalizeList(values)

  const handleAdd = (raw: string) => {
    const t = raw.trim()
    if (!t) {
      return
    }
    if (!allowDuplicates && list.some((x) => x === t)) {
      setDraft("")
      return
    }
    onChange([...list, t])
    setDraft("")
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      handleAdd(draft)
      return
    }
    if (e.key === "Backspace" && draft === "" && list.length > 0) {
      e.preventDefault()
      onChange(list.slice(0, -1))
    }
  }

  const handleRemove = (index: number) => {
    onChange(list.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-2" role="group" aria-label={label}>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs text-ink-muted">{label}</span>
        {hint ? <span className="text-xs text-warn/90">{hint}</span> : null}
      </div>
      <div className="rounded-lg border border-line bg-surface-0/90 px-2 py-2 focus-within:border-brand/50 focus-within:ring-1 focus-within:ring-brand/30">
        <div className="mb-2 flex min-h-[2rem] flex-wrap gap-1.5">
          {list.map((chip, i) => (
            <span
              key={`${chip}-${i}`}
              className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-0.5 text-xs text-ink"
            >
              <span className="max-w-[220px] truncate font-mono" title={chip}>
                {chip}
              </span>
              <button
                type="button"
                className="rounded-full px-1 text-aegean/90 hover:bg-surface-2 hover:text-ink"
                aria-label={`Remove ${chip}`}
                onClick={() => handleRemove(i)}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="w-full border-0 bg-transparent px-1 py-1 text-sm text-ink outline-none placeholder:text-ink-muted"
          aria-label={`${label} — add entry`}
        />
      </div>
      <p className="text-[11px] text-ink-muted">Press Enter to add. Backspace on empty removes the last chip.</p>
    </div>
  )
}
