import { useCallback, useState, type ClipboardEvent, type KeyboardEvent } from "react"

type TagChipInputProps = {
  items: string[]
  onChange: (next: string[]) => void
  label: string
  placeholder?: string
  hint?: string
}

export const TagChipInput = ({ items, onChange, label, placeholder, hint }: TagChipInputProps) => {
  const [draft, setDraft] = useState("")

  const commitDraft = useCallback(() => {
    const t = draft.trim()
    if (!t) {
      return
    }
    if (items.includes(t)) {
      setDraft("")
      return
    }
    onChange([...items, t])
    setDraft("")
  }, [draft, items, onChange])

  const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault()
      commitDraft()
      return
    }
    if (e.key === "Backspace" && draft === "" && items.length > 0) {
      e.preventDefault()
      onChange(items.slice(0, -1))
    }
  }

  const handlePaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData.getData("text")
    if (!pasted.includes(",") && !pasted.includes("\n") && !pasted.includes("\r")) {
      return
    }
    e.preventDefault()
    const parts = pasted
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
    if (parts.length === 0) {
      return
    }
    const next = [...items]
    for (const p of parts) {
      if (!next.includes(p)) {
        next.push(p)
      }
    }
    onChange(next)
    setDraft("")
  }

  const handleRemove = (index: number) => {
    onChange(items.filter((_, i) => i !== index))
  }

  return (
    <div className="space-y-1.5">
      <span className="block text-xs text-slate-400">{label}</span>
      <div
        className="flex flex-wrap items-center gap-1.5 min-h-[2.5rem] rounded-md border border-slate-700 bg-slate-950 px-2 py-1.5 focus-within:ring-2 focus-within:ring-emerald-500/35"
        role="group"
        aria-label={label}
      >
        {items.map((tag, i) => (
          <span
            key={`${tag}-${i}`}
            className="inline-flex max-w-full items-center gap-0.5 rounded-md border border-slate-600/80 bg-slate-800/90 pl-2 pr-0.5 py-0.5 text-xs text-slate-100"
          >
            <span className="truncate">{tag}</span>
            <button
              type="button"
              onClick={() => handleRemove(i)}
              className="shrink-0 rounded p-0.5 text-slate-400 hover:bg-slate-700 hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/60"
              aria-label={`Remove ${tag}`}
            >
              <span className="text-sm leading-none px-0.5">×</span>
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={items.length === 0 ? placeholder : undefined}
          className="min-w-[8rem] flex-1 bg-transparent py-0.5 text-sm text-slate-100 outline-none placeholder:text-slate-600"
          aria-label="Type a word and press Enter to add"
        />
      </div>
      {hint ? <p className="text-xs text-slate-600">{hint}</p> : null}
    </div>
  )
}
