import type { ReactNode } from "react"
import {
  LLM_GUARD_INPUT_SCANNERS,
  LLM_GUARD_OUTPUT_SCANNERS,
  type LlmField,
  llmGuardScannerDocUrl,
  makeScannerItem,
} from "../llm-guard-registry"
import type { LlmGuardConfig, LlmGuardScannerItem } from "../types"
import { NumberChipInput } from "./NumberChipInput"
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

const fieldHelpText = (f: LlmField): string | undefined => ("help" in f ? f.help : undefined)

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
      <p className="text-xs text-ink-muted">
        No configurable constructor parameters — behavior matches the stock class defaults in the official docs.
      </p>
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
          <span className="text-xs text-ink-muted">{f.label}</span>
          {isThresholdLike ? (
            <div className="flex flex-wrap gap-1.5">
              {THRESHOLD_PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setKey(f.key, p)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-mono transition ${
                    Math.abs(v - p) < 0.001
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
            className="w-full rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
          />
          {fieldHelpText(f) ? <p className="text-[11px] leading-relaxed text-ink-muted">{fieldHelpText(f)}</p> : null}
        </div>
      )
    }
    if (f.kind === "boolean") {
      const v = Boolean(params[f.key])
      return (
        <div className="space-y-1.5 rounded-lg border border-line/80 bg-surface-1/50 px-3 py-2">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-ink-muted">{f.label}</span>
            <PseudoSwitch checked={v} onChange={(nv) => setKey(f.key, nv)}>
              {v ? "On" : "Off"}
            </PseudoSwitch>
          </div>
          {fieldHelpText(f) ? <p className="text-[11px] leading-relaxed text-ink-muted">{fieldHelpText(f)}</p> : null}
        </div>
      )
    }
    if (f.kind === "string") {
      const val = params[f.key] != null ? String(params[f.key]) : ""
      return (
        <label className="block space-y-1">
          <span className="text-xs text-ink-muted">{f.label}</span>
          <input
            type="text"
            value={val}
            placeholder={f.placeholder}
            onChange={(e) => setKey(f.key, e.target.value)}
            className="w-full rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand/30"
          />
          {fieldHelpText(f) ? <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{fieldHelpText(f)}</p> : null}
        </label>
      )
    }
    if (f.kind === "strings") {
      const arr = Array.isArray(params[f.key]) ? (params[f.key] as unknown[]).map((x) => String(x)) : []
      const allowDup = f.key === "patterns"
      return (
        <div className="space-y-1">
          <StringChipInput
            label={f.label}
            hint={f.hint}
            values={arr}
            onChange={(next) => setKey(f.key, next)}
            placeholder="Type value, press Enter"
            allowDuplicates={allowDup}
          />
          {fieldHelpText(f) ? <p className="text-[11px] leading-relaxed text-ink-muted">{fieldHelpText(f)}</p> : null}
        </div>
      )
    }
    if (f.kind === "integers") {
      const arr = Array.isArray(params[f.key])
        ? (params[f.key] as unknown[])
            .map((x) => (typeof x === "number" ? x : Number.parseInt(String(x), 10)))
            .filter((n) => Number.isFinite(n))
        : []
      return (
        <div className="space-y-1">
          <NumberChipInput
            label={f.label}
            hint={f.hint}
            help={fieldHelpText(f)}
            values={arr}
            onChange={(next) => {
              const nextParams = { ...params }
              if (next.length === 0) {
                delete nextParams[f.key]
              } else {
                nextParams[f.key] = next
              }
              onParamsChange(nextParams)
            }}
            placeholder="e.g. 200 — Enter"
            min={1}
            max={999}
          />
        </div>
      )
    }
    if (f.kind === "select") {
      const cur = params[f.key] != null ? String(params[f.key]) : f.options[0]?.value ?? ""
      return (
        <label className="block space-y-1">
          <span className="text-xs text-ink-muted">{f.label}</span>
          <select value={cur} onChange={(e) => setKey(f.key, e.target.value)} className={fieldSelectClass}>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {fieldHelpText(f) ? <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">{fieldHelpText(f)}</p> : null}
        </label>
      )
    }
    return null
  }

  return (
    <div className="mt-3 grid gap-3 sm:grid-cols-2">
      {meta.fields.map((f) => (
        <div
          key={f.key}
          className={f.kind === "strings" || f.kind === "integers" ? "sm:col-span-2" : undefined}
        >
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
    <div className="mx-auto max-w-5xl space-y-8 text-sm text-ink">
      <div className="rounded-2xl border border-line bg-gradient-to-br from-surface-0 via-surface-1 to-brand/10 p-5 shadow-lg shadow-black/20">
        <h2 className="text-lg font-semibold text-ink">LLM Guard</h2>
        <p className="mt-1 text-xs text-ink-muted">
          Local scanners use the stock <span className="font-mono text-ink-muted">llm-guard</span> package (same classes as the official docs). Order matches{" "}
          <span className="font-mono text-ink-muted">scan_prompt</span> / <span className="font-mono text-ink-muted">scan_output</span>. Docs:{" "}
          <a className="text-aegean hover:underline" href="https://protectai.github.io/llm-guard/" target="_blank" rel="noreferrer">
            protectai.github.io/llm-guard
          </a>
          . Anonymize + Deanonymize share a vault only in <span className="font-mono text-ink-muted">/validate/full</span>.{" "}
          <span className="font-mono text-ink-muted">Fail fast</span> maps to{" "}
          <span className="font-mono text-ink-muted">scan_prompt(..., fail_fast=...)</span> /{" "}
          <span className="font-mono text-ink-muted">scan_output</span> (library default is off: run all scanners and collect every{" "}
          <span className="font-mono text-ink-muted">is_valid</span> flag). Scanner build/scan errors surface as HTTP errors, same as using LLM Guard directly.
        </p>
      </div>

      <section className="rounded-2xl border border-line bg-surface-0/50 p-5">
        <h3 className="text-sm font-semibold text-ink">Pipeline</h3>
        <p className="mt-1 text-xs text-ink-muted">Turn stages on or off without typing.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-line bg-surface-1/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink">Run on user input</span>
              <PseudoSwitch checked={llmGuard.run_on_input} onChange={(v) => patch({ run_on_input: v })}>
                {llmGuard.run_on_input ? "On" : "Off"}
              </PseudoSwitch>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface-1/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink">Run on model output</span>
              <PseudoSwitch checked={llmGuard.run_on_output} onChange={(v) => patch({ run_on_output: v })}>
                {llmGuard.run_on_output ? "On" : "Off"}
              </PseudoSwitch>
            </div>
          </div>
          <div className="rounded-xl border border-line bg-surface-1/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink">Fail fast (library: stop after first failing scanner)</span>
              <PseudoSwitch checked={llmGuard.fail_fast} onChange={(v) => patch({ fail_fast: v })}>
                {llmGuard.fail_fast ? "On" : "Off"}
              </PseudoSwitch>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
              Off = default <span className="font-mono">fail_fast=False</span> in LLM Guard (evaluate every scanner). On = same as{" "}
              <span className="font-mono">fail_fast=True</span> in the docs.
            </p>
          </div>
          <div className="rounded-xl border border-line bg-surface-1/40 p-4">
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm text-ink">Include retrieved context in output prompt</span>
              <PseudoSwitch
                checked={llmGuard.output_include_sources_in_prompt}
                onChange={(v) => patch({ output_include_sources_in_prompt: v })}
              >
                {llmGuard.output_include_sources_in_prompt ? "On" : "Off"}
              </PseudoSwitch>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
              For Relevance, FactualConsistency, etc.: append context after the user query when scanning output.
            </p>
          </div>
        </div>
      </section>

      <details className="rounded-2xl border border-line bg-surface-0/40 p-4">
        <summary className="cursor-pointer text-sm font-medium text-ink">Quick thresholds (syncs matching scanners)</summary>
        <p className="mt-2 text-xs text-ink-muted">
          One-tap presets plus fine numeric control. Updates TokenLimit, PromptInjection, Toxicity rows when those scanners exist.
        </p>
        <div className="mt-4 space-y-4">
          <div>
            <span className="text-xs text-ink-muted">Token limit</span>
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
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
              className="mt-2 w-full rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-sm"
            />
          </div>
          <div>
            <span className="text-xs text-ink-muted">Prompt injection threshold — {llmGuard.injection_threshold.toFixed(2)}</span>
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
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
              className="mt-2 w-full accent-brand"
            />
          </div>
          <div>
            <span className="text-xs text-ink-muted">Input toxicity — {llmGuard.toxicity_input_threshold.toFixed(2)}</span>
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
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
              className="mt-2 w-full accent-brand"
            />
          </div>
          <div>
            <span className="text-xs text-ink-muted">Output toxicity — {llmGuard.toxicity_output_threshold.toFixed(2)}</span>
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
                      ? "border-brand bg-brand/20 text-ink"
                      : "border-line bg-surface-1 text-ink-muted hover:border-line-bright"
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
              className="mt-2 w-full accent-brand"
            />
          </div>
        </div>
      </details>

      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-ink">Input scanners</h3>
            <p className="text-xs text-ink-muted">{llmGuard.input_scanners.length} configured · runs top → bottom</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-muted">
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

        {llmGuard.input_scanners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-0/40 px-4 py-8 text-center">
            <p className="text-sm text-ink-muted">No input scanners yet.</p>
            <p className="mt-2 text-xs text-ink-muted">
              Add scanners with <span className="font-mono text-ink">Add scanner</span> — order is{" "}
              <span className="font-mono text-ink">scan_prompt</span> order (top runs first). Validation responses include
              per-scanner results when LLM Guard runs.
            </p>
          </div>
        ) : null}
        <div className="space-y-3">
          {llmGuard.input_scanners.map((item, i) => {
            const meta = metaFor(item.name, "input")
            const docUrl = meta?.docSlug ? llmGuardScannerDocUrl("input", meta.docSlug) : null
            return (
              <article
                key={`in-${i}`}
                className={`rounded-2xl border p-4 transition ${
                  item.enabled ? "border-line bg-surface-0/60" : "border-line/80 bg-surface-0/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-ink">
                      <span className="font-mono text-xs font-normal text-aegean/90">{item.name}</span>{" "}
                      <span className="text-ink">{meta?.title ?? item.name}</span>{" "}
                      <span className="font-mono text-xs font-normal text-ink-muted">#{i + 1}</span>
                    </h4>
                    {meta?.description ? (
                      <details className="mt-2 max-w-2xl">
                        <summary className="cursor-pointer text-xs text-aegean hover:underline">About this scanner</summary>
                        <p className="mt-2 text-xs leading-relaxed text-ink-muted">{meta.description}</p>
                      </details>
                    ) : null}
                    {docUrl ? (
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex text-xs font-medium text-aegean hover:underline"
                      >
                        Official LLM Guard reference →
                      </a>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-stretch gap-2 sm:items-end">
                    <ScannerToolbar
                      enabled={item.enabled}
                      onEnabled={(v) => updateInputScanner(i, { ...item, enabled: v })}
                      onUp={() => moveInput(i, -1)}
                      onDown={() => moveInput(i, 1)}
                      onRemove={() => removeInput(i)}
                    />
                    <button
                      type="button"
                      className="rounded-lg border border-line bg-surface-1 px-3 py-1.5 text-xs text-ink-muted hover:border-line-bright hover:text-ink"
                      onClick={() => updateInputScanner(i, makeScannerItem(item.name, "input"))}
                    >
                      Reset params to defaults
                    </button>
                  </div>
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
            <h3 className="text-base font-semibold text-ink">Output scanners</h3>
            <p className="text-xs text-ink-muted">{llmGuard.output_scanners.length} configured · runs top → bottom</p>
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-muted">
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

        {llmGuard.output_scanners.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-line bg-surface-0/40 px-4 py-8 text-center">
            <p className="text-sm text-ink-muted">No output scanners yet.</p>
            <p className="mt-2 text-xs text-ink-muted">
              Add scanners with <span className="font-mono text-ink">Add scanner</span> — order is{" "}
              <span className="font-mono text-ink">scan_output</span> order. Pair <span className="font-mono">Deanonymize</span>{" "}
              with input <span className="font-mono">Anonymize</span> in full validation when using placeholders.
            </p>
          </div>
        ) : null}
        <div className="space-y-3">
          {llmGuard.output_scanners.map((item, i) => {
            const meta = metaFor(item.name, "output")
            const docUrl = meta?.docSlug ? llmGuardScannerDocUrl("output", meta.docSlug) : null
            return (
              <article
                key={`out-${i}`}
                className={`rounded-2xl border p-4 transition ${
                  item.enabled ? "border-line bg-surface-0/60" : "border-line/80 bg-surface-0/30 opacity-80"
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <h4 className="text-sm font-semibold text-ink">
                      <span className="font-mono text-xs font-normal text-aegean/90">{item.name}</span>{" "}
                      <span className="text-ink">{meta?.title ?? item.name}</span>{" "}
                      <span className="font-mono text-xs font-normal text-ink-muted">#{i + 1}</span>
                    </h4>
                    {meta?.description ? (
                      <details className="mt-2 max-w-2xl">
                        <summary className="cursor-pointer text-xs text-aegean hover:underline">About this scanner</summary>
                        <p className="mt-2 text-xs leading-relaxed text-ink-muted">{meta.description}</p>
                      </details>
                    ) : null}
                    {docUrl ? (
                      <a
                        href={docUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-flex text-xs font-medium text-aegean hover:underline"
                      >
                        Official LLM Guard reference →
                      </a>
                    ) : null}
                  </div>
                  <div className="flex flex-col items-stretch gap-2 sm:items-end">
                    <ScannerToolbar
                      enabled={item.enabled}
                      onEnabled={(v) => updateOutputScanner(i, { ...item, enabled: v })}
                      onUp={() => moveOutput(i, -1)}
                      onDown={() => moveOutput(i, 1)}
                      onRemove={() => removeOutput(i)}
                    />
                    <button
                      type="button"
                      className="rounded-lg border border-line bg-surface-1 px-3 py-1.5 text-xs text-ink-muted hover:border-line-bright hover:text-ink"
                      onClick={() => updateOutputScanner(i, makeScannerItem(item.name, "output"))}
                    >
                      Reset params to defaults
                    </button>
                  </div>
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
