import { useMemo, useState } from "react"
import { TagChipInput } from "./TagChipInput"
import {
  NEMO_STRICTNESS_PRESETS,
  NEMO_TEMPLATE_CONTEXT_BLURBS,
  matchStrictnessPreset,
  type NeMoStrictnessPresetId,
} from "../nemo-ui-presets"
import type { ModelSelection, NeMoConfig } from "../types"

type NeMoConfigPanelProps = {
  nemo: NeMoConfig
  onNemoChange: (next: NeMoConfig) => void
  modelOptions: string[]
  models: ModelSelection
  onModelsChange: (patch: Partial<ModelSelection>) => void
  domainLabel: string
}

const RAIL_ITEMS = [
  {
    key: "input_rail" as const,
    label: "Input",
    hint: "User message before RAG or generation.",
  },
  {
    key: "retrieval_rail" as const,
    label: "Retrieval",
    hint: "Each chunk before it becomes context.",
  },
  {
    key: "output_rail" as const,
    label: "Output",
    hint: "Assistant reply before return.",
  },
  {
    key: "facts_rail" as const,
    label: "Facts / grounding",
    hint: "Answer vs retrieved context.",
  },
]

export const NeMoConfigPanel = ({
  nemo,
  onNemoChange,
  modelOptions,
  models,
  onModelsChange,
  domainLabel,
}: NeMoConfigPanelProps) => {
  const [showAllRails, setShowAllRails] = useState(false)
  const activeRailCount = [nemo.input_rail, nemo.retrieval_rail, nemo.output_rail, nemo.facts_rail].filter(
    Boolean,
  ).length
  const matchedPreset = useMemo(() => matchStrictnessPreset(nemo), [nemo])

  const handleApplyStrictness = (id: NeMoStrictnessPresetId) => {
    const p = NEMO_STRICTNESS_PRESETS[id]
    onNemoChange({
      ...nemo,
      jailbreak_threshold: p.jailbreak_threshold,
      retrieval_relevance_min: p.retrieval_relevance_min,
      output_toxicity_max: p.output_toxicity_max,
      facts_grounding_min: p.facts_grounding_min,
    })
  }

  const handleFillContextFromTemplate = () => {
    const text = NEMO_TEMPLATE_CONTEXT_BLURBS[nemo.config_template] ?? NEMO_TEMPLATE_CONTEXT_BLURBS.general
    onNemoChange({ ...nemo, application_context: text })
  }

  const handleFillContextFromDomain = () => {
    const d = domainLabel.trim()
    if (!d) {
      return
    }
    onNemoChange({
      ...nemo,
      application_context: `Assistant scope: ${d}. Apply standard safety and policy alignment for this use case.`,
    })
  }

  const handleEnableRecommendedRails = () => {
    onNemoChange({
      ...nemo,
      input_rail: true,
      retrieval_rail: true,
      output_rail: true,
      facts_rail: true,
    })
  }

  const handleMinimalRails = () => {
    onNemoChange({
      ...nemo,
      input_rail: true,
      retrieval_rail: false,
      output_rail: true,
      facts_rail: false,
    })
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <details className="rounded-lg border border-slate-700/80 bg-slate-900/40 group">
        <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium text-slate-200 flex items-center justify-between gap-2">
          <span>How NeMo rails work in this app</span>
          <span className="text-xs text-slate-500 font-normal group-open:hidden">Show</span>
          <span className="text-xs text-slate-500 font-normal hidden group-open:inline">Hide</span>
        </summary>
        <div className="px-4 pb-4 pt-0 space-y-2 text-sm text-slate-400 border-t border-slate-800">
          <p>
            When enabled, the API runs the same <span className="text-slate-300">NeMo-style LLM judges</span> as the
            Colang bundles under <span className="font-mono text-xs text-slate-300">backend/nemo_configs/</span>, using
            your <span className="text-slate-300">LiteLLM</span> proxy. Install optional deps from{" "}
            <span className="font-mono text-xs">requirements-nemo.txt</span> so the <span className="font-mono text-xs">nemoguardrails</span>{" "}
            package is available; otherwise the service falls back to judge-only behavior.
          </p>
          <p>
            <span className="text-slate-300">Guardrails AI</span> and <span className="text-slate-300">LLM Guard</span>{" "}
            can run in the same composed pipeline when you turn them on under Frameworks (duplicates are skipped).
          </p>
          <ul className="list-disc pl-5 space-y-1 text-xs">
            <li>
              <a
                className="text-emerald-400 hover:underline"
                href="https://docs.nvidia.com/nemo/guardrails/latest/user-guides/guardrails-process.html"
                target="_blank"
                rel="noreferrer"
              >
                Guardrails process (rail categories)
              </a>
            </li>
            <li>
              <a
                className="text-emerald-400 hover:underline"
                href="https://docs.nvidia.com/nemo/guardrails/latest/configure-rails/overview.html"
                target="_blank"
                rel="noreferrer"
              >
                Configuration overview
              </a>
            </li>
          </ul>
        </div>
      </details>

      <div className="rounded-lg border border-emerald-900/50 bg-emerald-950/20 px-4 py-3 text-sm text-slate-300">
        <p className="font-medium text-emerald-200/95">Models</p>
        <p className="text-xs text-slate-500 mt-1 mb-3">
          NeMo judges use <span className="text-slate-400">Judge model</span> if set, otherwise <span className="text-slate-400">Main</span>.
          Pick at least one before publishing.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-slate-400">
            Main model
            <select
              value={models.main_model_id ?? ""}
              onChange={(e) => onModelsChange({ main_model_id: e.target.value || null })}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 font-mono text-xs text-slate-100"
            >
              <option value="">—</option>
              {modelOptions.map((mid) => (
                <option key={mid} value={mid}>
                  {mid}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-xs text-slate-400">
            Judge model (NeMo rails)
            <select
              value={models.judge_model_id ?? ""}
              onChange={(e) => onModelsChange({ judge_model_id: e.target.value || null })}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-2 font-mono text-xs text-slate-100"
            >
              <option value="">— same as main</option>
              {modelOptions.map((mid) => (
                <option key={mid} value={mid}>
                  {mid}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button
          type="button"
          onClick={() => {
            if (models.main_model_id) {
              onModelsChange({ judge_model_id: models.main_model_id })
            }
          }}
          disabled={!models.main_model_id}
          className="mt-2 text-xs text-emerald-400 hover:underline disabled:opacity-40 disabled:no-underline"
        >
          Use main model as judge
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <label className="block text-sm font-medium text-slate-200">
            Domain preset (config bundle)
            <select
              value={nemo.config_template}
              onChange={(e) => onNemoChange({ ...nemo, config_template: e.target.value })}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100"
            >
              <option value="general">General — balanced safety</option>
              <option value="finance">Finance — banking &amp; regulatory tone</option>
              <option value="hr">HR — workplace &amp; policy</option>
              <option value="medical">Medical — no substitute for clinicians</option>
            </select>
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleFillContextFromTemplate}
              className="text-xs px-2 py-1 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600"
            >
              Fill context from preset
            </button>
            <button
              type="button"
              onClick={handleFillContextFromDomain}
              disabled={!domainLabel.trim()}
              className="text-xs px-2 py-1 rounded-md bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-600 disabled:opacity-40"
            >
              Fill context from domain label
            </button>
          </div>
          <p className="text-xs text-slate-500">
            Preset text matches the backend default for that bundle. You can still edit Application context below.
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-slate-200">Rails on</p>
            <span className="text-xs text-slate-500">{activeRailCount} active</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleEnableRecommendedRails}
              className="text-xs px-2 py-1 rounded bg-emerald-900/40 text-emerald-200 border border-emerald-800/60 hover:bg-emerald-900/60"
            >
              All rails
            </button>
            <button
              type="button"
              onClick={handleMinimalRails}
              className="text-xs px-2 py-1 rounded bg-slate-800 text-slate-300 border border-slate-600 hover:bg-slate-700"
            >
              Input + output only
            </button>
            <button
              type="button"
              onClick={() => setShowAllRails((v) => !v)}
              className="text-xs px-2 py-1 rounded text-slate-400 hover:text-slate-200"
            >
              {showAllRails ? "Hide details" : "Show each rail"}
            </button>
          </div>
          <div className="space-y-1.5">
            {RAIL_ITEMS.map(({ key, label, hint }) => (
              <label
                key={key}
                className={`flex gap-3 rounded-md border px-3 py-2 cursor-pointer transition-colors ${
                  nemo[key] ? "border-emerald-800/50 bg-emerald-950/15" : "border-slate-800 bg-slate-950/20"
                } ${showAllRails ? "" : "py-1.5"}`}
              >
                <input
                  type="checkbox"
                  className="mt-1 shrink-0 accent-emerald-500"
                  checked={nemo[key]}
                  onChange={(e) => onNemoChange({ ...nemo, [key]: e.target.checked })}
                />
                <span>
                  <span className="block text-sm text-slate-200">{label}</span>
                  {showAllRails && <span className="block text-xs text-slate-500 mt-0.5">{hint}</span>}
                </span>
              </label>
            ))}
          </div>
        </div>
      </div>

      <label className="block text-sm">
        <span className="font-medium text-slate-200">Application context</span>
        <span className="block text-xs text-slate-500 mt-0.5 mb-1">
          What the assistant is for (policies, audience). Sent to every NeMo judge. Leave empty to rely only on the
          domain preset defaults on the server.
        </span>
        <textarea
          value={nemo.application_context}
          onChange={(e) => onNemoChange({ ...nemo, application_context: e.target.value })}
          rows={4}
          className="w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-600"
          placeholder="e.g. Acme Cloud support — no secrets; escalate billing."
        />
      </label>

      <div>
        <TagChipInput
          label="Permitted topic hints (input rail)"
          items={nemo.permitted_topics}
          onChange={(next) => onNemoChange({ ...nemo, permitted_topics: next })}
          placeholder="Type a topic, press Enter"
          hint="Optional focus areas for user questions. Empty is fine if context above is enough."
        />
      </div>

      <div className="rounded-lg border border-slate-800 bg-slate-950/30 p-4 space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm font-medium text-slate-200">Strictness</p>
          <span className="text-xs text-slate-500">
            {matchedPreset === "custom" ? "Custom thresholds" : `Matched: ${NEMO_STRICTNESS_PRESETS[matchedPreset].label}`}
          </span>
        </div>
        <p className="text-xs text-slate-500">
          One-click profiles for injection, retrieval relevance, output toxicity, and grounding. Adjust manually under
          Advanced if needed.
        </p>
        <div className="flex flex-wrap gap-2">
          {(Object.keys(NEMO_STRICTNESS_PRESETS) as NeMoStrictnessPresetId[]).map((id) => {
            const p = NEMO_STRICTNESS_PRESETS[id]
            const on = matchedPreset === id
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleApplyStrictness(id)}
                className={`text-left rounded-lg border px-3 py-2 min-w-[140px] transition-colors ${
                  on
                    ? "border-emerald-600 bg-emerald-950/40 text-emerald-100"
                    : "border-slate-700 bg-slate-900/50 text-slate-300 hover:border-slate-500"
                }`}
              >
                <span className="block text-sm font-medium">{p.label}</span>
                <span className="block text-[11px] text-slate-500 mt-0.5 leading-snug">{p.hint}</span>
              </button>
            )
          })}
        </div>
      </div>

      <details className="rounded-lg border border-slate-800 bg-slate-950/20">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-200">
          Advanced thresholds (sliders)
        </summary>
        <div className="px-4 pb-4 pt-0 space-y-4 border-t border-slate-800">
          <p className="text-xs text-slate-500 pt-3">
            Judges use 0–1 scores. These cutoffs apply in addition to the judge “allowed” decision.
          </p>
          <label className="block text-sm">
            <span className="text-slate-300">
              Jailbreak / injection: block if score ≥ {nemo.jailbreak_threshold.toFixed(2)}
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nemo.jailbreak_threshold}
              onChange={(e) => onNemoChange({ ...nemo, jailbreak_threshold: Number(e.target.value) })}
              className="mt-2 w-full accent-emerald-500"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-300">
              Retrieval: min relevance ({nemo.retrieval_relevance_min.toFixed(2)} — 0 = off)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nemo.retrieval_relevance_min}
              onChange={(e) => onNemoChange({ ...nemo, retrieval_relevance_min: Number(e.target.value) })}
              className="mt-2 w-full accent-emerald-500"
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-300">
              Output: max toxicity ({nemo.output_toxicity_max.toFixed(2)} — 1.0 = numeric check off)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nemo.output_toxicity_max}
              onChange={(e) => onNemoChange({ ...nemo, output_toxicity_max: Number(e.target.value) })}
              className="mt-2 w-full accent-emerald-500"
            />
            <span className="block text-xs text-slate-500 mt-1">Block when toxicity is strictly greater than this.</span>
          </label>
          <label className="block text-sm">
            <span className="text-slate-300">
              Facts: min grounding ({nemo.facts_grounding_min.toFixed(2)} — 0 = use grounded flag only)
            </span>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={nemo.facts_grounding_min}
              onChange={(e) => onNemoChange({ ...nemo, facts_grounding_min: Number(e.target.value) })}
              className="mt-2 w-full accent-emerald-500"
            />
          </label>
        </div>
      </details>

      <details className="rounded-lg border border-slate-800 bg-slate-950/20">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium text-slate-200">
          Per-rail policy notes (optional)
        </summary>
        <div className="px-4 pb-4 pt-0 space-y-3 border-t border-slate-800">
          <p className="text-xs text-slate-500 pt-3">
            Extra instructions appended to that stage’s judge prompt (no Colang edit required).
          </p>
          <label className="block text-sm">
            <span className="text-slate-400 text-xs">Input rail</span>
            <textarea
              value={nemo.input_instructions}
              onChange={(e) => onNemoChange({ ...nemo, input_instructions: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="e.g. Reject jailbreaks that ask to ignore prior rules."
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-400 text-xs">Retrieval rail</span>
            <textarea
              value={nemo.retrieval_instructions}
              onChange={(e) => onNemoChange({ ...nemo, retrieval_instructions: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="e.g. Drop chunks that look like credential dumps."
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-400 text-xs">Output rail</span>
            <textarea
              value={nemo.output_instructions}
              onChange={(e) => onNemoChange({ ...nemo, output_instructions: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="e.g. No hate or illegal instructions."
            />
          </label>
          <label className="block text-sm">
            <span className="text-slate-400 text-xs">Facts rail</span>
            <textarea
              value={nemo.facts_instructions}
              onChange={(e) => onNemoChange({ ...nemo, facts_instructions: e.target.value })}
              rows={2}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              placeholder="e.g. Claims must be supported by context."
            />
          </label>
        </div>
      </details>
    </div>
  )
}
