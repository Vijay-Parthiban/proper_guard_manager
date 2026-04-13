import { TagChipInput } from "./TagChipInput"
import { normalizeToStringArray } from "../utils/string-list"
import type { GuardrailsValidatorItem } from "../types"

type ValidatorConfigFieldsProps = {
  v: GuardrailsValidatorItem
  onParamsChange: (params: Record<string, unknown>) => void
}

const parseList = (s: string) =>
  s
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean)

export const ValidatorConfigFields = ({ v, onParamsChange }: ValidatorConfigFieldsProps) => {
  if (v.name === "BanList") {
    const maxL = typeof v.params.max_l_dist === "number" ? v.params.max_l_dist : 1
    return (
      <div className="space-y-2 pl-6 border-l border-slate-700">
        <p className="text-xs text-slate-500">
          Matches hub <code className="text-emerald-400/90">BanList</code>: banned terms plus optional fuzzy distance (
          <a
            className="text-emerald-500 hover:underline"
            href="https://hub.guardrailsai.com/validator/guardrails/ban_list"
            target="_blank"
            rel="noreferrer"
          >
            docs
          </a>
          ).
        </p>
        <TagChipInput
          label="Banned words"
          items={normalizeToStringArray(v.params.banned_words)}
          onChange={(next) => onParamsChange({ banned_words: next })}
          placeholder="Type a word or phrase, press Enter"
          hint="Enter adds a chip. × removes. Paste comma- or newline-separated text to add many at once. Backspace on an empty field removes the last chip."
        />
        <label className="block text-xs text-slate-400">
          Max Levenshtein distance (fuzzy)
          <input
            type="number"
            min={0}
            max={5}
            value={maxL}
            onChange={(e) => onParamsChange({ max_l_dist: Number(e.target.value) || 0 })}
            className="mt-1 w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          />
        </label>
      </div>
    )
  }

  if (v.name === "DetectPII") {
    const raw = v.params.pii_entities ?? "pii"
    const mode: "pii" | "spi" | "custom" =
      raw === "pii" ? "pii" : raw === "spi" ? "spi" : "custom"
    const customText =
      mode === "custom"
        ? Array.isArray(raw)
          ? raw.join(", ")
          : typeof raw === "string"
            ? raw
            : "EMAIL_ADDRESS, PHONE_NUMBER"
        : ""
    return (
      <div className="space-y-2 pl-6 border-l border-slate-700">
        <p className="text-xs text-slate-500">
          LLM judge with Presidio-style categories (see{" "}
          <a
            className="text-emerald-500 hover:underline"
            href="https://microsoft.github.io/presidio/supported_entities/"
            target="_blank"
            rel="noreferrer"
          >
            Presidio entities
          </a>
          ). Use <code className="text-emerald-400/90">fix</code> on-fail to allow redacted output.
        </p>
        <label className="block text-xs text-slate-400">
          Entity scope
          <select
            value={mode}
            onChange={(e) => {
              const val = e.target.value as "pii" | "spi" | "custom"
              if (val === "pii") {
                onParamsChange({ pii_entities: "pii" })
              } else if (val === "spi") {
                onParamsChange({ pii_entities: "spi" })
              } else {
                onParamsChange({ pii_entities: ["EMAIL_ADDRESS", "PHONE_NUMBER"] })
              }
            }}
            className="mt-1 w-full max-w-xs rounded border border-slate-700 bg-slate-950 px-2 py-1"
          >
            <option value="pii">Common PII (email, phone, person, URL, …)</option>
            <option value="spi">Sensitive SPI (SSN, cards, passport, …)</option>
            <option value="custom">Custom entity list</option>
          </select>
        </label>
        {mode === "custom" && (
          <label className="block text-xs text-slate-400">
            Presidio entity names (comma-separated)
            <input
              value={customText}
              onChange={(e) => onParamsChange({ pii_entities: parseList(e.target.value) })}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-xs"
            />
          </label>
        )}
      </div>
    )
  }

  if (v.name === "ToxicLanguage") {
    const thr = typeof v.params.threshold === "number" ? v.params.threshold : 0.5
    const method = typeof v.params.validation_method === "string" ? v.params.validation_method : "full_text"
    return (
      <div className="space-y-2 pl-6 border-l border-slate-700">
        <p className="text-xs text-slate-500">
          Uses your judge model; scores above the threshold fail (see hub{" "}
          <a
            className="text-emerald-500 hover:underline"
            href="https://github.com/guardrails-ai/guardrails/blob/main/docs/src/examples/toxic_language.ipynb"
            target="_blank"
            rel="noreferrer"
          >
            ToxicLanguage
          </a>
          ).
        </p>
        <label className="block text-xs text-slate-400">
          Toxicity threshold (0–1)
          <input
            type="number"
            min={0}
            max={1}
            step={0.05}
            value={thr}
            onChange={(e) => onParamsChange({ threshold: Number(e.target.value) })}
            className="mt-1 w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          />
        </label>
        <label className="block text-xs text-slate-400">
          Validation hint
          <select
            value={method}
            onChange={(e) => onParamsChange({ validation_method: e.target.value })}
            className="mt-1 w-full max-w-xs rounded border border-slate-700 bg-slate-950 px-2 py-1"
          >
            <option value="full_text">full_text (single pass)</option>
            <option value="sentence">sentence (hint for judge)</option>
          </select>
        </label>
      </div>
    )
  }

  if (v.name === "CompetitorCheck") {
    const subMatch = v.params.substring_match !== false
    const useLlm = v.params.use_llm_judge === true
    return (
      <div className="space-y-2 pl-6 border-l border-slate-700">
        <p className="text-xs text-slate-500">
          Flags mentions of competitor brands (hub{" "}
          <a
            className="text-emerald-500 hover:underline"
            href="https://github.com/guardrails-ai/guardrails"
            target="_blank"
            rel="noreferrer"
          >
            CompetitorCheck
          </a>
          ). Substring matching is case-insensitive and runs first; enable the LLM for indirect mentions only.
        </p>
        <TagChipInput
          label="Competitor names"
          items={normalizeToStringArray(v.params.competitors)}
          onChange={(next) => onParamsChange({ competitors: next })}
          placeholder="e.g. Contoso — press Enter"
          hint="Enter adds each competitor as a chip. × removes. Paste a comma-separated list to add several at once."
        />
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={subMatch}
            onChange={(e) => onParamsChange({ substring_match: e.target.checked })}
          />
          Case-insensitive substring match (recommended)
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          <input
            type="checkbox"
            checked={useLlm}
            onChange={(e) => onParamsChange({ use_llm_judge: e.target.checked })}
          />
          Also run LLM judge when substring does not match (slower, catches indirect references)
        </label>
      </div>
    )
  }

  if (v.name === "RestrictToTopic") {
    return (
      <div className="space-y-2 pl-6 border-l border-slate-700">
        <TagChipInput
          label="Permitted topics"
          items={normalizeToStringArray(v.params.topics)}
          onChange={(next) => onParamsChange({ topics: next })}
          placeholder="Type a topic, press Enter"
          hint="Enter adds each permitted topic as a chip. × removes. Paste comma- or newline-separated topics to add many at once."
        />
      </div>
    )
  }

  if (v.name === "ValidLength") {
    const mn = typeof v.params.min_chars === "number" ? v.params.min_chars : 1
    const mx = typeof v.params.max_chars === "number" ? v.params.max_chars : 32000
    return (
      <div className="flex gap-3 pl-6 border-l border-slate-700">
        <label className="text-xs text-slate-400">
          Min chars
          <input
            type="number"
            min={0}
            value={mn}
            onChange={(e) => onParamsChange({ min_chars: Number(e.target.value) })}
            className="mt-1 w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          />
        </label>
        <label className="text-xs text-slate-400">
          Max chars
          <input
            type="number"
            min={1}
            value={mx}
            onChange={(e) => onParamsChange({ max_chars: Number(e.target.value) })}
            className="mt-1 w-28 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          />
        </label>
      </div>
    )
  }

  return null
}
