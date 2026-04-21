import { type KeyboardEvent, useState } from "react"

type Props = {
  label: string
  hint?: string
  help?: string
  values: number[]
  onChange: (next: number[]) => void
  placeholder?: string
  min?: number
  max?: number
}

const normalize = (v: unknown): number[] => {
  if (!Array.isArray(v)) {
    return []
  }
  const out: number[] = []
  for (const x of v) {
    const n = typeof x === "number" ? x : Number.parseInt(String(x).trim(), 10)
    if (Number.isFinite(n)) {
      out.push(n)
    }
  }
  return out
}

export const NumberChipInput = ({
  label,
  hint,
  help,
  values,
  onChange,
  placeholder = "e.g. 200 — Enter to add",
  min,
  max,
}: Props) => {
  const [draft, setDraft] = useState("")
  const list = normalize(values)

  const inRange = (n: number) => {
    if (min !== undefined && n < min) {
      return false
    }
    if (max !== undefined && n > max) {
      return false
    }
    return true
  }

  const handleAdd = (raw: string) => {
    const n = Number.parseInt(raw.trim(), 10)
    if (!Number.isFinite(n) || !inRange(n)) {
      setDraft("")
      return
    }
    if (list.includes(n)) {
      setDraft("")
      return
    }
    onChange([...list, n].sort((a, b) => a - b))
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

  return (
    <div className="space-y-2" role="group" aria-label={label}>
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs text-ink-muted">{label}</span>
        {hint ? <span className="text-xs text-warn/90">{hint}</span> : null}
      </div>
      {help ? <p className="text-[11px] leading-relaxed text-ink-muted">{help}</p> : null}
      <div className="rounded-lg border border-line bg-surface-0/90 px-2 py-2 focus-within:border-brand/50 focus-within:ring-1 focus-within:ring-brand/30">
        <div className="mb-2 flex min-h-[2rem] flex-wrap gap-1.5">
          {list.map((chip, i) => (
            <span
              key={`${chip}-${i}`}
              className="inline-flex items-center gap-1 rounded-full border border-brand/40 bg-brand/10 px-2.5 py-0.5 text-xs font-mono text-ink"
            >
              {chip}
              <button
                type="button"
                className="rounded-full px-1 text-aegean/90 hover:bg-surface-2 hover:text-ink"
                aria-label={`Remove ${chip}`}
                onClick={() => onChange(list.filter((_, j) => j !== i))}
              >
                ×
              </button>
            </span>
          ))}
        </div>
        <input
          type="text"
          inputMode="numeric"
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          className="w-full bg-transparent px-1 py-1 text-sm text-ink outline-none placeholder:text-ink-muted/70"
        />
      </div>
    </div>
  )
}
