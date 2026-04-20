import type { LlmGuardScannerItem } from "./types"

export type LlmField =
  | {
      kind: "number"
      key: string
      label: string
      min?: number
      max?: number
      step?: number
    }
  | { kind: "boolean"; key: string; label: string }
  | { kind: "string"; key: string; label: string; placeholder?: string }
  | { kind: "strings"; key: string; label: string; hint?: string }
  | { kind: "select"; key: string; label: string; options: { value: string; label: string }[] }

export type LlmScannerMeta = {
  name: string
  title: string
  description: string
  fields: LlmField[]
  noParams?: boolean
}

/** Enum `.value` strings as expected by llm-guard constructors. */
const MATCH_TOX_GIB = [
  { value: "full", label: "full" },
  { value: "sentence", label: "sentence" },
]

const MATCH_PROMPT_INJECTION = [
  { value: "full", label: "full" },
  { value: "sentence", label: "sentence" },
  { value: "truncate_token_head_tail", label: "truncate_token_head_tail" },
  { value: "truncate_head_tail", label: "truncate_head_tail" },
  { value: "chunks", label: "chunks" },
]

const MATCH_STR = [
  { value: "str", label: "str" },
  { value: "word", label: "word" },
]

const MATCH_REGEX_OUTPUT = [
  { value: "search", label: "search" },
  { value: "fullmatch", label: "fullmatch" },
]

const MATCH_REGEX_INPUT = [
  { value: "search", label: "search" },
  { value: "fullmatch", label: "fullmatch" },
  { value: "all", label: "all" },
]

const REDACT_MODES = [
  { value: "all", label: "Full (all)" },
  { value: "partial", label: "Partial (leading/trailing)" },
  { value: "hash", label: "Hash" },
]

const DEANON_STRATEGY = [
  { value: "exact", label: "exact" },
  { value: "case_insensitive", label: "case_insensitive" },
  { value: "fuzzy", label: "fuzzy" },
  { value: "combined_exact_fuzzy", label: "combined_exact_fuzzy" },
]

export const LLM_GUARD_INPUT_SCANNERS: LlmScannerMeta[] = [
  {
    name: "PromptInjection",
    title: "Prompt injection",
    description: "Classifier for jailbreak / injection attempts.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_PROMPT_INJECTION },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Toxicity",
    title: "Toxicity",
    description: "Toxic language classifier (input).",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "TokenLimit",
    title: "Token limit",
    description: "Enforce max tokens (tiktoken).",
    fields: [
      { kind: "number", key: "limit", label: "Max tokens", min: 64, max: 200000, step: 1 },
      { kind: "string", key: "encoding_name", label: "Encoding", placeholder: "cl100k_base" },
      { kind: "string", key: "model_name", label: "tiktoken model (optional)", placeholder: "" },
    ],
  },
  {
    name: "BanSubstrings",
    title: "Ban substrings",
    description: "Block or redact specific substrings.",
    fields: [
      { kind: "strings", key: "substrings", label: "Banned substrings", hint: "Required" },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_STR },
      { kind: "boolean", key: "case_sensitive", label: "Case sensitive" },
      { kind: "boolean", key: "redact", label: "Redact instead of block" },
      { kind: "boolean", key: "contains_all", label: "Require all substrings" },
    ],
  },
  {
    name: "BanTopics",
    title: "Ban topics",
    description: "Zero-shot topic blocking.",
    fields: [
      { kind: "strings", key: "topics", label: "Topics to ban" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanCompetitors",
    title: "Ban competitors",
    description:
      "NER org entities vs your list (exact token match). The API adds case variants from your entries. The model must surface the brand as an organization (e.g. Microsoft works; odd spellings may not).",
    fields: [
      { kind: "strings", key: "competitors", label: "Competitor / brand names" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "redact", label: "Redact" },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanCode",
    title: "Ban code",
    description: "Detect code-like content.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Code",
    title: "Code languages",
    description: "Allow or block specific programming languages.",
    fields: [
      { kind: "strings", key: "languages", label: "Languages (e.g. Python — use exact labels from LLM Guard)" },
      { kind: "boolean", key: "is_blocked", label: "Treat list as blocked (vs allowed)" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Gibberish",
    title: "Gibberish",
    description: "Detect nonsensical text.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "InvisibleText",
    title: "Invisible text",
    description: "Strip invisible / suspicious Unicode.",
    fields: [],
    noParams: true,
  },
  {
    name: "Language",
    title: "Language",
    description: "Restrict allowed natural languages (ISO 639-1).",
    fields: [
      { kind: "strings", key: "valid_languages", label: "Allowed languages (ISO codes, e.g. en)" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Regex",
    title: "Regex",
    description: "Allow or block regex patterns.",
    fields: [
      { kind: "strings", key: "patterns", label: "Regex patterns" },
      { kind: "boolean", key: "is_blocked", label: "Patterns are blocked" },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_REGEX_INPUT },
      { kind: "boolean", key: "redact", label: "Redact matches" },
    ],
  },
  {
    name: "Secrets",
    title: "Secrets",
    description:
      "detect-secrets plugins plus vendor-shaped keys often missing there (e.g. nvapi-, sk-proj-, sk-ant-api, xai-).",
    fields: [{ kind: "select", key: "redact_mode", label: "Redact mode", options: REDACT_MODES }],
  },
  {
    name: "Sentiment",
    title: "Sentiment",
    description: "VADER sentiment; fails if compound below threshold.",
    fields: [
      { kind: "number", key: "threshold", label: "Min compound (e.g. -0.3)", min: -1, max: 1, step: 0.05 },
      { kind: "string", key: "lexicon", label: "NLTK lexicon id", placeholder: "vader_lexicon" },
    ],
  },
  {
    name: "Anonymize",
    title: "Anonymize",
    description:
      "Redact PII into placeholders (Presidio-based). Matches llm-guard Anonymize: vault is injected server-side. Optional hidden_names / allowed_names per official docs.",
    fields: [
      { kind: "strings", key: "hidden_names", label: "Hidden names (redact these literals)", hint: "Optional" },
      { kind: "strings", key: "allowed_names", label: "Allowed names (never redact)", hint: "Optional" },
      { kind: "strings", key: "entity_types", label: "Entity types (optional)" },
      { kind: "string", key: "preamble", label: "Preamble prefix", placeholder: "" },
      { kind: "boolean", key: "use_faker", label: "Use faker values" },
      { kind: "number", key: "threshold", label: "NER threshold", min: 0, max: 1, step: 0.05 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
      {
        kind: "select",
        key: "language",
        label: "Language",
        options: [
          { value: "en", label: "en" },
          { value: "zh", label: "zh" },
        ],
      },
    ],
  },
]

export const LLM_GUARD_OUTPUT_SCANNERS: LlmScannerMeta[] = [
  {
    name: "Toxicity",
    title: "Toxicity",
    description: "Toxic language classifier (output).",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Bias",
    title: "Bias",
    description: "Detect biased language.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanSubstrings",
    title: "Ban substrings",
    description: "Block or redact substrings in model output.",
    fields: [
      { kind: "strings", key: "substrings", label: "Substrings" },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_STR },
      { kind: "boolean", key: "case_sensitive", label: "Case sensitive" },
      { kind: "boolean", key: "redact", label: "Redact" },
      { kind: "boolean", key: "contains_all", label: "Require all" },
    ],
  },
  {
    name: "BanTopics",
    title: "Ban topics",
    description: "Block topics in output.",
    fields: [
      { kind: "strings", key: "topics", label: "Topics" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanCompetitors",
    title: "Ban competitors",
    description:
      "NER org entities in the model reply vs your list; the API adds case variants. Short or ambiguous phrases may not yield an org hit.",
    fields: [
      { kind: "strings", key: "competitors", label: "Competitor / brand names" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "redact", label: "Redact" },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanCode",
    title: "Ban code",
    description: "Detect code in output.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Code",
    title: "Code languages",
    description: "Control programming languages in output.",
    fields: [
      { kind: "strings", key: "languages", label: "Languages (exact labels, e.g. Python)" },
      { kind: "boolean", key: "is_blocked", label: "List is blocked" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Deanonymize",
    title: "Deanonymize",
    description: "Restore placeholders using the shared vault (use with input Anonymize in /validate/full).",
    fields: [{ kind: "select", key: "matching_strategy", label: "Matching", options: DEANON_STRATEGY }],
  },
  {
    name: "FactualConsistency",
    title: "Factual consistency",
    description: "NLI entailment between user prompt and output (enable “Include sources…” for RAG).",
    fields: [
      { kind: "number", key: "minimum_score", label: "Minimum entailment", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Gibberish",
    title: "Gibberish",
    description: "Detect gibberish in output.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "JSON",
    title: "JSON",
    description: "Validate / repair JSON in output.",
    fields: [
      { kind: "number", key: "required_elements", label: "Min JSON elements", min: 0, max: 1000, step: 1 },
      { kind: "boolean", key: "repair", label: "Attempt repair" },
    ],
  },
  {
    name: "Language",
    title: "Language",
    description: "Restrict output language.",
    fields: [
      { kind: "strings", key: "valid_languages", label: "Allowed languages" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "LanguageSame",
    title: "Language same",
    description: "Output language should match prompt language.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "MaliciousURLs",
    title: "Malicious URLs",
    description: "Classify URLs as malicious.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "NoRefusal",
    title: "No refusal",
    description: "Detect model refusal patterns.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "NoRefusalLight",
    title: "No refusal (light)",
    description: "Lightweight substring-based refusal detection.",
    fields: [],
    noParams: true,
  },
  {
    name: "ReadingTime",
    title: "Reading time",
    description: "Cap estimated reading time of the answer.",
    fields: [
      { kind: "number", key: "max_time", label: "Max minutes", min: 0.1, max: 120, step: 0.1 },
      { kind: "boolean", key: "truncate", label: "Truncate if too long" },
    ],
  },
  {
    name: "Regex",
    title: "Regex",
    description: "Regex patterns on output.",
    fields: [
      { kind: "strings", key: "patterns", label: "Regex patterns" },
      { kind: "boolean", key: "is_blocked", label: "Blocked list" },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_REGEX_OUTPUT },
      { kind: "boolean", key: "redact", label: "Redact" },
    ],
  },
  {
    name: "Relevance",
    title: "Relevance",
    description: "Embedding similarity between user prompt and output.",
    fields: [
      { kind: "number", key: "threshold", label: "Min similarity", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Sensitive",
    title: "Sensitive",
    description:
      "PII/sensitive entities in model output (same family as Anonymize). Advanced: regex_patterns / recognizer_conf are supported in Python but not exposed here—use custom profiles or code if needed.",
    fields: [
      { kind: "strings", key: "entity_types", label: "Entity types (optional)" },
      { kind: "boolean", key: "redact", label: "Redact" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "Sentiment",
    title: "Sentiment",
    description: "VADER on output text.",
    fields: [
      { kind: "number", key: "threshold", label: "Min compound", min: -1, max: 1, step: 0.05 },
      { kind: "string", key: "lexicon", label: "Lexicon id", placeholder: "vader_lexicon" },
    ],
  },
  {
    name: "URLReachability",
    title: "URL reachability",
    description:
      "Extract URLs from output and GET each one; pass if status is in success_status_codes (default 200/201/202 if omitted). See llm-guard URLReachability.",
    fields: [
      {
        kind: "strings",
        key: "success_status_codes",
        label: "HTTP status codes treated as success",
        hint: "e.g. 200, 201, 301 (integers as strings)",
      },
      { kind: "number", key: "timeout", label: "Timeout (seconds)", min: 1, max: 120, step: 1 },
    ],
  },
]

const byName = <T extends { name: string }>(list: T[], name: string) => list.find((x) => x.name === name)

export const defaultParamsForScanner = (name: string, stage: "input" | "output"): Record<string, unknown> => {
  const meta = stage === "input" ? byName(LLM_GUARD_INPUT_SCANNERS, name) : byName(LLM_GUARD_OUTPUT_SCANNERS, name)
  if (!meta || meta.noParams) {
    return {}
  }
  const out: Record<string, unknown> = {}
  for (const f of meta.fields) {
    if (f.kind === "number") {
      if (f.key === "threshold") {
        out[f.key] = 0.5
      } else if (f.key === "limit") {
        out[f.key] = 4096
      } else if (f.key === "minimum_score") {
        out[f.key] = 0.75
      } else if (f.key === "max_time") {
        out[f.key] = 5
      } else if (f.key === "timeout") {
        out[f.key] = 5
      } else if (f.key === "required_elements") {
        out[f.key] = 0
      } else {
        out[f.key] = f.min !== undefined ? f.min : 0
      }
    } else if (f.kind === "boolean") {
      out[f.key] = f.key === "repair" ? true : false
    } else if (f.kind === "string") {
      out[f.key] = f.key === "encoding_name" ? "cl100k_base" : ""
    } else if (f.kind === "strings") {
      out[f.key] = []
    } else if (f.kind === "select") {
      out[f.key] = f.options[0]?.value ?? ""
    }
  }
  if (name === "PromptInjection" && typeof out.threshold === "number") {
    out.threshold = 0.92
  }
  if (name === "Toxicity" && stage === "output" && typeof out.threshold === "number") {
    out.threshold = 0.7
  }
  if (name === "Sentiment" && typeof out.threshold === "number") {
    out.threshold = stage === "input" ? -0.3 : -0.1
  }
  if (
    name === "URLReachability" &&
    Array.isArray(out.success_status_codes) &&
    out.success_status_codes.length === 0
  ) {
    delete out.success_status_codes
  }
  return out
}

export const makeScannerItem = (name: string, stage: "input" | "output"): LlmGuardScannerItem => ({
  name,
  enabled: true,
  params: defaultParamsForScanner(name, stage),
})

/** Scanner class names from the packaged llm-guard (must match ``providers/llm_guard_scanner_catalog.py``). */
export const LLM_GUARD_INPUT_SCANNER_NAMES: readonly string[] = LLM_GUARD_INPUT_SCANNERS.map((s) => s.name)

export const LLM_GUARD_OUTPUT_SCANNER_NAMES: readonly string[] = LLM_GUARD_OUTPUT_SCANNERS.map((s) => s.name)
