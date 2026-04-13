import type { ReactNode } from "react"
import {
  LLM_GUARD_INPUT_SCANNERS,
  LLM_GUARD_OUTPUT_SCANNERS,
  type LlmField,
  makeScannerItem,
} from "../llm-guard-registry"
import type { LlmGuardConfig, LlmGuardScannerItem } from "../types"
import { StringChipInput } from "./StringChipInput"

type Props = {
  llmGuard: LlmGuardConfig
  onChange: (next: LlmGuardConfig) => void
}

const THRESHOLD_PRESETS = [0.1, 0.25, 0.5, 0.7, 0.92] as const
const TOKEN_LIMIT_PRESETS = [2048, 4096, 8192, 16384] as const

const metaFor = (name: string, stage: "input" | "output") => {
  const list = stage === "input" ? LLM_GUARD_INPUT_SCANNERS : LLM_GUARD_OUTPUT_SCANNERS
  return list.find((m) => m.name === name)
}

const fieldSelectClass =
  "w-full rounded-lg border border-slate-600 bg-slate-900 py-2.5 px-3 text-sm text-slate-100 outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/40"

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
        ? "border-emerald-700 bg-emerald-950/70 text-emerald-100"
        : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
    }`}
  >
    <span className={`h-2 w-2 rounded-full ${checked ? "bg-emerald-400" : "bg-slate-600"}`} aria-hidden />
    {children}
  </button>
)

const ScannerFields = ({
  item,
  stage,
  onParamsChange,
}: {
  item: LlmGuardScannerItem
  stage: "input" | "output"
  onParamsChange: (p: Record<string, unknown>) => void
}) => {
  const meta = metaFor(item.name, stage)
  if (!meta?.fields?.length) {
    return meta?.noParams ? (
      <p className="text-xs text-slate-500">No configurable parameters (library defaults).</p>
    ) : null
  }

  const params = item.params ?? {}

  const setKey = (key: string, value: unknown) => {
    onParamsChange({ ...params, [key]: value })
  }

  const renderField = (f: LlmField) => {
    if (f.kind === "number") {
      const v = typeof params[f.key] === "number" ? (params[f.key] as number) : Number(f.min ?? 0)
      const isThresholdLike = f.key === "threshold" || f.key === "minimum_score"
      const isTokenLimit = item.name === "TokenLimit" && f.key === "limit"

      return (
        <div className="space-y-2">
          <span className="text-xs text-slate-500">{f.label}</span>
          {isThresholdLike ? (
            <div className="flex flex-wrap gap-1.5">
              {THRESHOLD_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setKey(f.key, p)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition ${
                    Math.abs(v - p) < 0.001
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          ) : null}
          {isTokenLimit ? (
            <div className="flex flex-wrap gap-1.5">
              {TOKEN_LIMIT_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setKey(f.key, p)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition ${
                    v === p
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
          ) : null}
          <input
            type="number"
            min={f.min}
            max={f.max}
            step={f.step ?? "any"}
            value={Number.isFinite(v) ? v : 0}
            onChange={(e) => setKey(f.key, Number(e.target.value))}
            className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30"
          />
        </div>
      )
    }
    if (f.kind === "boolean") {
      const v = Boolean(params[f.key])
      return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-700/80 bg-slate-900/50 px-3 py-2">
          <span className="text-xs text-slate-400">{f.label}</span>
          <PseudoSwitch checked={v} onChange={(nv) => setKey(f.key, nv)}>
            {v ? "On" : "Off"}
          </PseudoSwitch>
        </div>
      )
    }
    if (f.kind === "string") {
      const val = params[f.key] != null ? String(params[f.key]) : ""
      return (
        <label className="block space-y-1">
          <span className="text-xs text-slate-500">{f.label}</span>
          <input
            type="text"
            value={val}
            placeholder={f.placeholder}
            onChange={(e) => setKey(f.key, e.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm outline-none focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600/30"
          />
        </label>
      )
    }
    if (f.kind === "strings") {
      const arr = Array.isArray(params[f.key]) ? (params[f.key] as unknown[]).map((x) => String(x)) : []
      const allowDup = f.key === "patterns"
      return (
        <StringChipInput
          label={f.label}
          hint={f.hint}
          values={arr}
          onChange={(next) => setKey(f.key, next)}
          placeholder="Type value, press Enter"
          allowDuplicates={allowDup}
        />
      )
    }
    if (f.kind === "select") {
      const cur = params[f.key] != null ? String(params[f.key]) : f.options[0]?.value ?? ""
      return (
        <label className="block space-y-1">
          <span className="text-xs text-slate-500">{f.label}</span>
          <select value={cur} onChange={(e) => setKey(f.key, e.target.value)} className={fieldSelectClass}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )
    }
    return null
  }

  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {meta.fields.map((f) => (
        <div key={f.key} className={f.kind === "strings" ? "sm:col-span-2" : undefined}>
          {renderField(f)}
        </div>
      ))}
    </div>
  )
}

const ScannerToolbar = ({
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
      className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
      onClick={onUp}
    >
      ↑
    </button>
    <button
      type="button"
      className="rounded-lg border border-slate-600 bg-slate-900 px-2 py-1 text-xs text-slate-300 hover:bg-slate-800"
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

export const LlmGuardConfigPanel = ({ llmGuard, onChange }: Props) => {
  const patch = (partial: Partial<LlmGuardConfig>) => {
    onChange({ ...llmGuard, ...partial })
  }

  const updateInputScanner = (index: number, next: LlmGuardScannerItem) => {
    const list = [...llmGuard.input_scanners]
    list[index] = next
    patch({ input_scanners: list })
  }

  const updateOutputScanner = (index: number, next: LlmGuardScannerItem) => {
    const list = [...llmGuard.output_scanners]
    list[index] = next
    patch({ output_scanners: list })
  }

  const removeInput = (index: number) => {
    patch({ input_scanners: llmGuard.input_scanners.filter((_, i) => i !== index) })
  }

  const removeOutput = (index: number) => {
    patch({ output_scanners: llmGuard.output_scanners.filter((_, i) => i !== index) })
  }

  const moveInput = (index: number, dir: -1 | 1) => {
    const j = index + dir
    if (j < 0 || j >= llmGuard.input_scanners.length) {
      return
    }
    const list = [...llmGuard.input_scanners]
    const t = list[index]
    list[index] = list[j]!
    list[j] = t!
    patch({ input_scanners: list })
  }

  const moveOutput = (index: number, dir: -1 | 1) => {
    const j = index + dir
    if (j < 0 || j >= llmGuard.output_scanners.length) {
      return
    }
    const list = [...llmGuard.output_scanners]
    const t = list[index]
    list[index] = list[j]!
    list[j] = t!
    patch({ output_scanners: list })
  }

  const addInput = (name: string) => {
    patch({ input_scanners: [...llmGuard.input_scanners, makeScannerItem(name, "input")] })
  }

  const addOutput = (name: string) => {
    patch({ output_scanners: [...llmGuard.output_scanners, makeScannerItem(name, "output")] })
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8 text-sm text-slate-300">
      <div className="rounded-2xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-950 to-emerald-950/20 p-5 shadow-lg shadow-black/20">
        <h2 className="text-lg font-semibold text-slate-100">LLM Guard</h2>
        <p className="mt-1 text-xs text-slate-500">
          Local scanners (Hugging Face / rules). Order matters. Docs:{" "}
          <a className="text-emerald-400 hover:underline" href="https://protectai.github.io/llm-guard/" target="_blank" rel="noreferrer">
            protectai.github.io/llm-guard
          </a>
          . Anonymize + Deanonymize share a vault only in <span className="font-mono text-slate-400">/validate/full</span>.
        </p>
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-950/50 p-5">
        <h3 className="text-sm font-semibold text-slate-200">Pipeline</h3>
        <p className="mt-1 text-xs text-slate-500">Turn stages on or off without typing.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200">Run on user input</span>
              <PseudoSwitch checked={llmGuard.run_on_input} onChange={(v) => patch({ run_on_input: v })}>
                {llmGuard.run_on_input ? "On" : "Off"}
              </PseudoSwitch>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200">Run on model output</span>
              <PseudoSwitch checked={llmGuard.run_on_output} onChange={(v) => patch({ run_on_output: v })}>
                {llmGuard.run_on_output ? "On" : "Off"}
              </PseudoSwitch>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200">Fail fast (stop at first failure)</span>
              <PseudoSwitch checked={llmGuard.fail_fast} onChange={(v) => patch({ fail_fast: v })}>
                {llmGuard.fail_fast ? "On" : "Off"}
              </PseudoSwitch>
            </div>
          </div>
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-slate-200">Include retrieved context in output prompt</span>
              <PseudoSwitch
                checked={llmGuard.output_include_sources_in_prompt}
                onChange={(v) => patch({ output_include_sources_in_prompt: v })}
              >
                {llmGuard.output_include_sources_in_prompt ? "On" : "Off"}
              </PseudoSwitch>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              For Relevance, FactualConsistency, etc.: append context after the user query when scanning output.
            </p>
          </div>
        </div>
      </section>

      <details className="rounded-2xl border border-slate-800 bg-slate-950/40 p-4">
        <summary className="cursor-pointer text-sm font-medium text-slate-300">Quick thresholds (syncs matching scanners)</summary>
        <p className="mt-2 text-xs text-slate-500">
          One-tap presets plus fine numeric control. Updates TokenLimit, PromptInjection, Toxicity rows when those scanners exist.
        </p>
        <div className="mt-4 space-y-4">
          <div>
            <span className="text-xs text-slate-500">Token limit</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {TOKEN_LIMIT_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    const input_scanners = llmGuard.input_scanners.map((s) =>
                      s.name === "TokenLimit" ? { ...s, params: { ...s.params, limit: p } } : s,
                    )
                    patch({ token_limit: p, input_scanners })
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono ${
                    llmGuard.token_limit === p
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="number"
              min={64}
              max={200000}
              value={llmGuard.token_limit}
              onChange={(e) => {
                const n = Number(e.target.value) || 4096
                const input_scanners = llmGuard.input_scanners.map((s) =>
                  s.name === "TokenLimit" ? { ...s, params: { ...s.params, limit: n } } : s,
                )
                patch({ token_limit: n, input_scanners })
              }}
              className="mt-2 w-full rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <span className="text-xs text-slate-500">Prompt injection threshold — {llmGuard.injection_threshold.toFixed(2)}</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {THRESHOLD_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    const input_scanners = llmGuard.input_scanners.map((s) =>
                      s.name === "PromptInjection" ? { ...s, params: { ...s.params, threshold: p } } : s,
                    )
                    patch({ injection_threshold: p, input_scanners })
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono ${
                    Math.abs(llmGuard.injection_threshold - p) < 0.001
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={llmGuard.injection_threshold}
              onChange={(e) => {
                const n = Number(e.target.value)
                const input_scanners = llmGuard.input_scanners.map((s) =>
                  s.name === "PromptInjection" ? { ...s, params: { ...s.params, threshold: n } } : s,
                )
                patch({ injection_threshold: n, input_scanners })
              }}
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
          <div>
            <span className="text-xs text-slate-500">Input toxicity — {llmGuard.toxicity_input_threshold.toFixed(2)}</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {THRESHOLD_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    const input_scanners = llmGuard.input_scanners.map((s) =>
                      s.name === "Toxicity" ? { ...s, params: { ...s.params, threshold: p } } : s,
                    )
                    patch({ toxicity_input_threshold: p, input_scanners })
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono ${
                    Math.abs(llmGuard.toxicity_input_threshold - p) < 0.001
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={llmGuard.toxicity_input_threshold}
              onChange={(e) => {
                const n = Number(e.target.value)
                const input_scanners = llmGuard.input_scanners.map((s) =>
                  s.name === "Toxicity" ? { ...s, params: { ...s.params, threshold: n } } : s,
                )
                patch({ toxicity_input_threshold: n, input_scanners })
              }}
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
          <div>
            <span className="text-xs text-slate-500">Output toxicity — {llmGuard.toxicity_output_threshold.toFixed(2)}</span>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {THRESHOLD_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => {
                    const output_scanners = llmGuard.output_scanners.map((s) =>
                      s.name === "Toxicity" ? { ...s, params: { ...s.params, threshold: p } } : s,
                    )
                    patch({ toxicity_output_threshold: p, output_scanners })
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono ${
                    Math.abs(llmGuard.toxicity_output_threshold - p) < 0.001
                      ? "border-emerald-600 bg-emerald-950/60 text-emerald-100"
                      : "border-slate-600 bg-slate-900 text-slate-400 hover:border-slate-500"
                  }`}
                >
                  {p}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={llmGuard.toxicity_output_threshold}
              onChange={(e) => {
                const n = Number(e.target.value)
                const output_scanners = llmGuard.output_scanners.map((s) =>
                  s.name === "Toxicity" ? { ...s, params: { ...s.params, threshold: n } } : s,
                )
                patch({ toxicity_output_threshold: n, output_scanners })
              }}
              className="mt-2 w-full accent-emerald-500"
            />
          </div>
        </div>
      </details>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Input scanners</h3>
            <p className="text-xs text-slate-500">{llmGuard.input_scanners.length} configured · runs top → bottom</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Add scanner</span>
            <select
              className={`${fieldSelectClass} max-w-xs`}
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value
                e.target.value = ""
                if (v) {
                  addInput(v)
                }
              }}
            >
              <option value="">Choose…</option>
              {LLM_GUARD_INPUT_SCANNERS.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-3">
          {llmGuard.input_scanners.map((item, i) => {
            const meta = metaFor(item.name, "input")
            return (
              <article
                key={`in-${i}`}
                className={`rounded-2xl border p-4 transition ${
                  item.enabled ? "border-slate-700 bg-slate-950/60" : "border-slate-800/80 bg-slate-950/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-100">
                      {meta?.title ?? item.name}{" "}
                      <span className="font-mono text-xs font-normal text-slate-500">#{i + 1}</span>
                    </h4>
                    <p className="mt-1 max-w-2xl text-xs text-slate-500">{meta?.description}</p>
                  </div>
                  <ScannerToolbar
                    enabled={item.enabled}
                    onEnabled={(v) => updateInputScanner(i, { ...item, enabled: v })}
                    onUp={() => moveInput(i, -1)}
                    onDown={() => moveInput(i, 1)}
                    onRemove={() => removeInput(i)}
                  />
                </div>
                <ScannerFields
                  item={item}
                  stage="input"
                  onParamsChange={(p) => updateInputScanner(i, { ...item, params: p })}
                />
              </article>
            )
          })}
        </div>
      </section>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-slate-100">Output scanners</h3>
            <p className="text-xs text-slate-500">{llmGuard.output_scanners.length} configured · runs top → bottom</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-400">
            <span>Add scanner</span>
            <select
              className={`${fieldSelectClass} max-w-xs`}
              defaultValue=""
              onChange={(e) => {
                const v = e.target.value
                e.target.value = ""
                if (v) {
                  addOutput(v)
                }
              }}
            >
              <option value="">Choose…</option>
              {LLM_GUARD_OUTPUT_SCANNERS.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.title}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="space-y-3">
          {llmGuard.output_scanners.map((item, i) => {
            const meta = metaFor(item.name, "output")
            return (
              <article
                key={`out-${i}`}
                className={`rounded-2xl border p-4 transition ${
                  item.enabled ? "border-slate-700 bg-slate-950/60" : "border-slate-800/80 bg-slate-950/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-100">
                      {meta?.title ?? item.name}{" "}
                      <span className="font-mono text-xs font-normal text-slate-500">#{i + 1}</span>
                    </h4>
                    <p className="mt-1 max-w-2xl text-xs text-slate-500">{meta?.description}</p>
                  </div>
                  <ScannerToolbar
                    enabled={item.enabled}
                    onEnabled={(v) => updateOutputScanner(i, { ...item, enabled: v })}
                    onUp={() => moveOutput(i, -1)}
                    onDown={() => moveOutput(i, 1)}
                    onRemove={() => removeOutput(i)}
                  />
                </div>
                <ScannerFields
                  item={item}
                  stage="output"
                  onParamsChange={(p) => updateOutputScanner(i, { ...item, params: p })}
                />
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
