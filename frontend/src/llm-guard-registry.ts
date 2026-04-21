import type { LlmGuardScannerItem } from "./types"

type FieldHelp = { help?: string }

export type LlmField =
  | ({
      kind: "number"
      key: string
      label: string
      min?: number
      max?: number
      step?: number
    } & FieldHelp)
  | ({ kind: "boolean"; key: string; label: string } & FieldHelp)
  | ({ kind: "string"; key: string; label: string; placeholder?: string } & FieldHelp)
  | ({ kind: "strings"; key: string; label: string; hint?: string } & FieldHelp)
  | ({ kind: "integers"; key: string; label: string; hint?: string } & FieldHelp)
  | ({
      kind: "select"
      key: string
      label: string
      options: { value: string; label: string }[]
    } & FieldHelp)

export type LlmScannerMeta = {
  name: string
  title: string
  /** URL slug on protectai.github.io/llm-guard/{input|output}_scanners/{docSlug}/ */
  docSlug: string
  description: string
  fields: LlmField[]
  noParams?: boolean
}

export const LLM_GUARD_DOCS_BASE = "https://protectai.github.io/llm-guard"

export function llmGuardScannerDocUrl(stage: "input" | "output", docSlug: string): string {
  const seg = stage === "input" ? "input_scanners" : "output_scanners"
  return `${LLM_GUARD_DOCS_BASE}/${seg}/${docSlug}/`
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
    docSlug: "prompt_injection",
    title: "Prompt injection",
    description: "Classifier for jailbreak / injection attempts.",
    fields: [
      {
        kind: "number",
        key: "threshold",
        label: "Threshold",
        min: 0,
        max: 1,
        step: 0.01,
        help: "Above this model score, the prompt is treated as invalid (see official benchmark tables).",
      },
      {
        kind: "select",
        key: "match_type",
        label: "Match type",
        options: MATCH_PROMPT_INJECTION,
        help: "How text is split before classification (full prompt vs sentences vs chunks).",
      },
      {
        kind: "boolean",
        key: "use_onnx",
        label: "Use ONNX",
        help: "Use ONNX weights when true (requires compatible optional deps in your environment).",
      },
    ],
  },
  {
    name: "Toxicity",
    docSlug: "toxicity",
    title: "Toxicity",
    description: "Toxic language classifier (input).",
    fields: [
      {
        kind: "number",
        key: "threshold",
        label: "Threshold",
        min: 0,
        max: 1,
        step: 0.01,
        help: "If any monitored toxicity score exceeds this value, the scanner marks the text invalid.",
      },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB, help: "Evaluate whole prompt or each sentence." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference path." },
    ],
  },
  {
    name: "TokenLimit",
    docSlug: "token_limit",
    title: "Token limit",
    description: "Enforce max tokens (tiktoken).",
    fields: [
      { kind: "number", key: "limit", label: "Max tokens", min: 64, max: 200000, step: 1, help: "Hard cap on token count for the prompt." },
      {
        kind: "string",
        key: "encoding_name",
        label: "Encoding",
        placeholder: "cl100k_base",
        help: "tiktoken encoding name (see OpenAI / tiktoken docs).",
      },
      {
        kind: "string",
        key: "model_name",
        label: "tiktoken model (optional)",
        placeholder: "",
        help: "Optional model id for encoding resolution; leave blank when using encoding_name only.",
      },
    ],
  },
  {
    name: "BanSubstrings",
    docSlug: "ban_substrings",
    title: "Ban substrings",
    description: "Block or redact specific substrings.",
    fields: [
      { kind: "strings", key: "substrings", label: "Banned substrings", hint: "Required" },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_STR, help: "String vs word boundary matching." },
      { kind: "boolean", key: "case_sensitive", label: "Case sensitive" },
      { kind: "boolean", key: "redact", label: "Redact instead of block", help: "When true, matching spans are replaced instead of failing." },
      { kind: "boolean", key: "contains_all", label: "Require all substrings", help: "When true, every listed substring must appear to trigger." },
    ],
  },
  {
    name: "BanTopics",
    docSlug: "ban_topics",
    title: "Ban topics",
    description: "Zero-shot topic blocking.",
    fields: [
      { kind: "strings", key: "topics", label: "Topics to ban" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Topic classifier confidence gate." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "BanCompetitors",
    docSlug: "ban_competitors",
    title: "Ban competitors",
    description:
      "Runs an organization NER model, then blocks only when an ORG span exactly matches (after trim) one of your strings and the NER score meets threshold. Person names or phrases the model does not label ORG will not match — use Ban substrings or Regex for literal word bans.",
    fields: [
      { kind: "strings", key: "competitors", label: "Competitor / brand names" },
      { kind: "number", key: "threshold", label: "NER confidence threshold", min: 0, max: 1, step: 0.01, help: "ORG span score must meet this to count as a hit." },
      { kind: "boolean", key: "redact", label: "Redact", help: "Replace detected competitor spans when true." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX for the NER model." },
    ],
  },
  {
    name: "BanCode",
    docSlug: "ban_code",
    title: "Ban code",
    description: "Detect code-like content.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Library default for input BanCode is high (~0.97); tune for your traffic." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Code",
    docSlug: "code",
    title: "Code languages",
    description: "Allow or block specific programming languages.",
    fields: [
      {
        kind: "strings",
        key: "languages",
        label: "Languages (e.g. Python)",
        hint: "Use labels your model variant expects",
        help: "List of programming languages to allow or block depending on is_blocked.",
      },
      {
        kind: "boolean",
        key: "is_blocked",
        label: "Treat list as blocked (vs allowed)",
        help: "True: block when listed languages detected. False: only allow listed languages.",
      },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Detector confidence gate." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Gibberish",
    docSlug: "gibberish",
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
    docSlug: "invisible_text",
    title: "Invisible text",
    description: "Strip invisible / suspicious Unicode.",
    fields: [],
    noParams: true,
  },
  {
    name: "Language",
    docSlug: "language",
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
    docSlug: "regex",
    title: "Regex",
    description: "Allow or block regex patterns.",
    fields: [
      { kind: "strings", key: "patterns", label: "Regex patterns", hint: "One pattern per chip" },
      {
        kind: "boolean",
        key: "is_blocked",
        label: "Patterns are blocked",
        help: "True: matching patterns fail the scan. False: only text that does not match any pattern is allowed (allow-list).",
      },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_REGEX_INPUT },
      { kind: "boolean", key: "redact", label: "Redact matches", help: "Replace matches instead of failing when the scanner supports it." },
    ],
  },
  {
    name: "Secrets",
    docSlug: "secrets",
    title: "Secrets",
    description: "Stock llm-guard Secrets scanner (detect-secrets); redact mode matches library `redact_mode` values.",
    fields: [
      {
        kind: "select",
        key: "redact_mode",
        label: "Redact mode",
        options: REDACT_MODES,
        help: "How detected secrets are redacted in the returned string (see detect-secrets / LLM Guard docs).",
      },
    ],
  },
  {
    name: "Sentiment",
    docSlug: "sentiment",
    title: "Sentiment",
    description: "VADER sentiment; fails if compound below threshold.",
    fields: [
      {
        kind: "number",
        key: "threshold",
        label: "Min compound (e.g. -0.3)",
        min: -1,
        max: 1,
        step: 0.05,
        help: "Input default in the library is often around -0.3; more negative = allow more negative sentiment.",
      },
      { kind: "string", key: "lexicon", label: "NLTK lexicon id", placeholder: "vader_lexicon", help: "VADER lexicon resource id (usually vader_lexicon)." },
    ],
  },
  {
    name: "Anonymize",
    docSlug: "anonymize",
    title: "Anonymize",
    description: "Redact PII into placeholders; uses an in-memory vault per request (pair with output Deanonymize in full pipeline).",
    fields: [
      {
        kind: "strings",
        key: "entity_types",
        label: "Entity types (optional)",
        hint: "Leave empty for library default set",
        help: "Presidio entity types to detect (e.g. PERSON, EMAIL_ADDRESS).",
      },
      {
        kind: "strings",
        key: "hidden_names",
        label: "Hidden names (optional)",
        help: "Additional exact strings to always treat as sensitive tokens.",
      },
      {
        kind: "strings",
        key: "allowed_names",
        label: "Allowed names (optional)",
        help: "Strings that should not be anonymized even if they look like entities.",
      },
      { kind: "string", key: "preamble", label: "Preamble prefix", placeholder: "", help: "Optional prefix inserted before anonymized spans in logs." },
      { kind: "boolean", key: "use_faker", label: "Use faker values", help: "Replace with plausible fake values instead of generic placeholders." },
      { kind: "number", key: "threshold", label: "NER threshold", min: 0, max: 1, step: 0.05, help: "Recognizer confidence for accepting a detection." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX for underlying models." },
      {
        kind: "select",
        key: "language",
        label: "Language",
        options: [
          { value: "en", label: "en" },
          { value: "zh", label: "zh" },
        ],
        help: "Analyzer language pack (see LLM Guard supported languages).",
      },
    ],
  },
]

export const LLM_GUARD_OUTPUT_SCANNERS: LlmScannerMeta[] = [
  {
    name: "Toxicity",
    docSlug: "toxicity",
    title: "Toxicity",
    description: "Toxic language classifier (output).",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Library default for output is often ~0.7; raise/lower per your tolerance." },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Bias",
    docSlug: "bias",
    title: "Bias",
    description: "Detect biased language.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Bias score above this fails the scan." },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "BanSubstrings",
    docSlug: "ban_substrings",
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
    docSlug: "ban_topics",
    title: "Ban topics",
    description: "Block topics in output.",
    fields: [
      { kind: "strings", key: "topics", label: "Topics" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Output BanTopics default in the library is often higher than input; tune to your use case." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "BanCompetitors",
    docSlug: "ban_competitors",
    title: "Ban competitors",
    description:
      "Same ORG-NER + exact-list behavior as input Ban competitors: only organization spans from the model count. For literal phrases or names regardless of entity type, use Ban substrings or Regex.",
    fields: [
      { kind: "strings", key: "competitors", label: "Competitor / brand names" },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "redact", label: "Redact" },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "BanCode",
    docSlug: "ban_code",
    title: "Ban code",
    description: "Detect code in output.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Output BanCode default in the library is typically ~0.9." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Code",
    docSlug: "code",
    title: "Code languages",
    description: "Control programming languages in output.",
    fields: [
      { kind: "strings", key: "languages", label: "Languages (exact labels, e.g. Python)" },
      { kind: "boolean", key: "is_blocked", label: "List is blocked", help: "Same semantics as input Code scanner." },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Deanonymize",
    docSlug: "deanonymize",
    title: "Deanonymize",
    description: "Restore placeholders using the shared vault (use with input Anonymize in /validate/full).",
    fields: [
      {
        kind: "select",
        key: "matching_strategy",
        label: "Matching strategy",
        options: DEANON_STRATEGY,
        help: "How placeholders are matched back to vault entries (exact vs fuzzy).",
      },
    ],
  },
  {
    name: "FactualConsistency",
    docSlug: "factual_consistency",
    title: "Factual consistency",
    description: "NLI entailment between user prompt and output (enable “Include sources…” for RAG).",
    fields: [
      {
        kind: "number",
        key: "minimum_score",
        label: "Minimum entailment score",
        min: 0,
        max: 1,
        step: 0.01,
        help: "NLI entailment between prompt (and optional sources) and model output; below this fails.",
      },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Gibberish",
    docSlug: "gibberish",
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
    docSlug: "json",
    title: "JSON",
    description: "Validate / repair JSON in output.",
    fields: [
      { kind: "number", key: "required_elements", label: "Min JSON elements", min: 0, max: 1000, step: 1 },
      { kind: "boolean", key: "repair", label: "Attempt repair" },
    ],
  },
  {
    name: "Language",
    docSlug: "language",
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
    docSlug: "language_same",
    title: "Language same",
    description: "Output language should match prompt language.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "MaliciousURLs",
    docSlug: "malicious_urls",
    title: "Malicious URLs",
    description: "Classify URLs as malicious.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX" },
    ],
  },
  {
    name: "NoRefusal",
    docSlug: "no_refusal",
    title: "No refusal",
    description: "Detect model refusal patterns.",
    fields: [
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01 },
      { kind: "select", key: "match_type", label: "Match type", options: MATCH_TOX_GIB },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "NoRefusalLight",
    docSlug: "no_refusal",
    title: "No refusal (light)",
    description: "Lightweight substring-based refusal detection.",
    fields: [],
    noParams: true,
  },
  {
    name: "ReadingTime",
    docSlug: "reading_time",
    title: "Reading time",
    description: "Cap estimated reading time of the answer.",
    fields: [
      { kind: "number", key: "max_time", label: "Max reading time (minutes)", min: 0.1, max: 120, step: 0.1, help: "Required constructor argument in the library." },
      { kind: "boolean", key: "truncate", label: "Truncate if too long", help: "Shorten output when it exceeds the time budget." },
    ],
  },
  {
    name: "Regex",
    docSlug: "regex",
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
    docSlug: "relevance",
    title: "Relevance",
    description: "Embedding similarity between user prompt and output.",
    fields: [
      { kind: "number", key: "threshold", label: "Min similarity", min: 0, max: 1, step: 0.01, help: "Cosine-style similarity gate; enable “Include retrieved context…” for RAG-style prompts." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Sensitive",
    docSlug: "sensitive",
    title: "Sensitive",
    description: "Detect sensitive entities in output.",
    fields: [
      { kind: "strings", key: "entity_types", label: "Entity types (optional)", hint: "Leave empty for defaults" },
      { kind: "boolean", key: "redact", label: "Redact", help: "Replace sensitive spans when supported." },
      { kind: "number", key: "threshold", label: "Threshold", min: 0, max: 1, step: 0.01, help: "Recognizer confidence gate." },
      { kind: "boolean", key: "use_onnx", label: "Use ONNX", help: "Optional ONNX inference." },
    ],
  },
  {
    name: "Sentiment",
    docSlug: "sentiment",
    title: "Sentiment",
    description: "VADER on output text.",
    fields: [
      { kind: "number", key: "threshold", label: "Min compound", min: -1, max: 1, step: 0.05, help: "Output default in the library is often around -0.1." },
      { kind: "string", key: "lexicon", label: "Lexicon id", placeholder: "vader_lexicon" },
    ],
  },
  {
    name: "URLReachability",
    docSlug: "url_reachability",
    title: "URL reachability",
    description: "HTTP check URLs found in output (network I/O).",
    fields: [
      {
        kind: "integers",
        key: "success_status_codes",
        label: "Treat as success (HTTP codes)",
        hint: "Optional — leave empty for library default",
        help: "Only these response codes count as reachable. Example: 200, 204. Omit all chips to use upstream defaults.",
      },
      { kind: "number", key: "timeout", label: "Timeout (seconds)", min: 1, max: 120, step: 1, help: "Per-request HTTP timeout for each URL probe." },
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
    } else if (f.kind === "integers") {
      /* optional list — omit key until user adds values */
    }
  }
  if (name === "BanCompetitors") {
    out.redact = true
  }
  if (name === "BanCode" && typeof out.threshold === "number") {
    out.threshold = stage === "input" ? 0.97 : 0.9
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
  return out
}

export const makeScannerItem = (name: string, stage: "input" | "output"): LlmGuardScannerItem => ({
  name,
  enabled: true,
  params: defaultParamsForScanner(name, stage),
})
