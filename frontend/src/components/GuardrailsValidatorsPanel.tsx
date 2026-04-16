import type { ReactNode } from "react"
import { GUARDRAILS_VALIDATOR_CATALOG, makeGuardrailsValidatorItem } from "../guardrails-registry"
import type { GuardrailsAIConfig, GuardrailsValidatorItem } from "../types"
import { ValidatorConfigFields } from "./ValidatorConfigFields"

export type GuardrailsValidatorsPanelProps =
  | {
      scope?: "profile"
      guardrailsAi: GuardrailsAIConfig
      onChange: (next: GuardrailsAIConfig) => void
    }
  | {
      scope: "route"
      validators: GuardrailsValidatorItem[]
      onChange: (next: GuardrailsValidatorItem[]) => void
      heading?: string
      subheading?: string
    }

const fieldSelectClass =
  "w-full rounded-lg border border-line bg-surface-1 py-2.5 px-3 text-sm text-ink outline-none focus:border-brand focus:ring-1 focus:ring-brand/40"

const PseudoSwitch = ({
  checked,
  onChange,
  children,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  children: ReactNode
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition ${
      checked
        ? "border-brand/80 bg-brand/15 text-ink"
        : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
    }`}
  >
    <span className={`h-2 w-2 rounded-full ${checked ? "bg-brand" : "bg-ink-muted"}`} aria-hidden />
    {children}
  </button>
)

const ValidatorToolbar = ({
  enabled,
  onEnabled,
  onUp,
  onDown,
  onRemove,
}: {
  enabled: boolean
  onEnabled: (v: boolean) => void
  onUp: () => void
  onDown: () => void
  onRemove: () => void
}) => (
  <div className="flex flex-wrap items-center gap-2">
    <PseudoSwitch checked={enabled} onChange={onEnabled}>
      {enabled ? "Enabled" : "Disabled"}
    </PseudoSwitch>
    <button
      type="button"
      className="rounded-lg border border-line bg-surface-1 px-2 py-1 text-xs text-ink hover:bg-surface-3"
      onClick={onUp}
    >
      ↑
    </button>
    <button
      type="button"
      className="rounded-lg border border-line bg-surface-1 px-2 py-1 text-xs text-ink hover:bg-surface-3"
      onClick={onDown}
    >
      ↓
    </button>
    <button
      type="button"
      className="rounded-lg border border-red-900/50 bg-red-950/30 px-2 py-1 text-xs text-red-200 hover:bg-red-950/50"
      onClick={onRemove}
    >
      Remove
    </button>
  </div>
)

const metaFor = (name: string) => GUARDRAILS_VALIDATOR_CATALOG.find((m) => m.name === name)

export const GuardrailsValidatorsPanel = (props: GuardrailsValidatorsPanelProps) => {
  const routeMode = props.scope === "route"
  const validators = routeMode ? props.validators : props.guardrailsAi.validators

  const setValidators = (list: GuardrailsValidatorItem[]) => {
    if (routeMode) {
      props.onChange(list)
      return
    }
    props.onChange({ ...props.guardrailsAi, validators: list })
  }

  const updateValidator = (index: number, next: GuardrailsValidatorItem) => {
    const list = [...validators]
    list[index] = next
    setValidators(list)
  }

  const removeValidator = (index: number) => {
    setValidators(validators.filter((_, i) => i !== index))
  }

  const moveValidator = (index: number, dir: -1 | 1) => {
    const j = index + dir
    if (j < 0 || j >= validators.length) {
      return
    }
    const list = [...validators]
    const t = list[index]
    list[index] = list[j]!
    list[j] = t!
    setValidators(list)
  }

  const addValidator = (name: string) => {
    if (validators.some((v) => v.name === name)) {
      return
    }
    setValidators([...validators, makeGuardrailsValidatorItem(name)])
  }

  const availableToAdd = GUARDRAILS_VALIDATOR_CATALOG.filter((m) => !validators.some((v) => v.name === m.name))

  const heroTitle = routeMode ? props.heading ?? "Guardrails AI" : "Guardrails AI"
  const heroBody = routeMode ? (
    <p className="mt-1 text-xs text-ink-muted leading-relaxed">
      {props.subheading ?? "Validators for this HTTP route only — independent from other endpoints."}
    </p>
  ) : (
    <p className="mt-1 text-xs text-ink-muted leading-relaxed">
      Hub-aligned validators. Order matters for orchestration. Docs:{" "}
      <a className="text-aegean hover:underline" href="https://hub.guardrailsai.com/" target="_blank" rel="noreferrer">
        hub.guardrailsai.com
      </a>
      . Add validators from the list, then tune parameters. Runtime runs only validators you enable below.
    </p>
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6 text-sm text-ink">
      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface-0 via-surface-1 to-brand/10 p-5 shadow-lg shadow-black/20">
        <h2 className="text-lg font-semibold text-ink">{heroTitle}</h2>
        {heroBody}
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink">Validators</h3>
            <p className="text-xs text-ink-muted">
              {validators.length} configured · runs top → bottom
            </p>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-muted">
            <span>Add validator</span>
            <select
              className={`${fieldSelectClass} max-w-xs`}
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value
                e.target.value = ""
                if (v) {
                  addValidator(v)
                }
              }}
            >
              <option value="">{availableToAdd.length ? "Choose…" : "All added"}</option>
              {availableToAdd.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        {validators.length === 0 ? (
          <p className="rounded-xl border border-line/80 bg-surface-0/50 px-4 py-6 text-center text-sm text-ink-muted">
            No validators yet. Use <span className="font-medium text-ink">Add validator</span> to choose from the Guardrails
            Hub catalog.
          </p>
        ) : null}

        <div className="space-y-3">
          {validators.map((item, i) => {
            const meta = metaFor(item.name)
            return (
              <article
                key={`${item.name}-${i}`}
                className={`rounded-2xl border p-4 transition ${
                  item.enabled ? "border-line bg-surface-0/60" : "border-line/80 bg-surface-0/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-ink">
                      {meta?.title ?? item.name}{" "}
                      <span className="font-mono text-xs font-normal text-ink-muted">#{i + 1}</span>
                    </h4>
                    <p className="mt-1 max-w-2xl text-xs text-ink-muted">{meta?.description}</p>
                  </div>
                  <ValidatorToolbar
                    enabled={item.enabled}
                    onEnabled={(v) => updateValidator(i, { ...item, enabled: v })}
                    onUp={() => moveValidator(i, -1)}
                    onDown={() => moveValidator(i, 1)}
                    onRemove={() => removeValidator(i)}
                  />
                </div>
                <label className="mt-3 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  On fail
                  <select
                    value={item.on_fail}
                    onChange={(e) => updateValidator(i, { ...item, on_fail: e.target.value })}
                    className="pg-select max-w-[12rem] py-1.5 text-xs"
                  >
                    <option value="block">block</option>
                    <option value="fix">fix</option>
                    <option value="reask">reask</option>
                  </select>
                </label>
                <ValidatorConfigFields
                  v={item}
                  onParamsChange={(p) =>
                    updateValidator(i, { ...item, params: { ...item.params, ...p } })
                  }
                />
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
