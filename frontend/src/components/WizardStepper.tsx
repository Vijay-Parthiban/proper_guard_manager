import type { KeyboardEvent } from "react"

type WizardStepperProps = {
  steps: readonly string[]
  current: number
  onStepChange: (index: number) => void
}

export const WizardStepper = ({ steps, current, onStepChange }: WizardStepperProps) => {
  return (
    <nav aria-label="Profile setup steps" className="w-full">
      <ol className="flex flex-wrap items-center gap-2 sm:gap-1">
        {steps.map((label, i) => {
          const done = i < current
          const active = i === current
          const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault()
              onStepChange(i)
            }
          }
          return (
            <li key={label} className="flex items-center gap-1 sm:gap-0">
              {i > 0 ? (
                <span className="mx-1 hidden sm:inline text-line-bright select-none" aria-hidden>
                  →
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => onStepChange(i)}
                onKeyDown={handleKeyDown}
                tabIndex={0}
                aria-current={active ? "step" : undefined}
                className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left transition-all duration-300 sm:min-w-[8.5rem] sm:flex-col sm:items-start sm:gap-1.5 sm:py-3 ${
                  active
                    ? "border-brand/90 bg-surface-2 shadow-[0_0_28px_-10px_rgba(232,149,76,0.4)]"
                    : done
                      ? "border-line bg-surface-1/90 hover:border-aegean/35"
                      : "border-line/50 bg-surface-0/60 hover:border-line text-ink-muted"
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold font-mono ${
                    active
                      ? "bg-brand text-surface-0"
                      : done
                        ? "bg-aegean/20 text-aegean"
                        : "bg-surface-3 text-ink-muted"
                  }`}
                >
                  {done ? "✓" : i + 1}
                </span>
                <span
                  className={`text-xs sm:text-[13px] font-semibold leading-tight ${
                    active ? "text-ink" : done ? "text-ink/90" : "text-ink-muted"
                  }`}
                >
                  {label}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
