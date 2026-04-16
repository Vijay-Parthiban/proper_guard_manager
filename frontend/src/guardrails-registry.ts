import type { GuardrailsValidatorItem } from "./types"

export type GuardrailsValidatorMeta = {
  name: string
  title: string
  description: string
}

const templates: Record<string, () => GuardrailsValidatorItem> = {
  DocumentFormat: () => ({
    name: "DocumentFormat",
    enabled: true,
    params: {
      allowed_extensions: [".pdf", ".txt", ".md", ".docx", ".html"],
      allowed_mime_types: [
        "application/pdf",
        "text/plain",
        "text/markdown",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "text/html",
      ],
      min_bytes: 1,
      max_bytes: 25_000_000,
      magic_sniff: true,
      require_mime_extension_agreement: false,
    },
    on_fail: "block",
  }),
  BanList: () => ({
    name: "BanList",
    enabled: true,
    params: { banned_words: [] as string[], max_l_dist: 1 },
    on_fail: "block",
  }),
  DetectPII: () => ({
    name: "DetectPII",
    enabled: true,
    params: { pii_entities: "pii" },
    on_fail: "fix",
  }),
  ToxicLanguage: () => ({
    name: "ToxicLanguage",
    enabled: true,
    params: { threshold: 0.5, validation_method: "full_text" },
    on_fail: "block",
  }),
  CompetitorCheck: () => ({
    name: "CompetitorCheck",
    enabled: true,
    params: {
      competitors: [] as string[],
      substring_match: true,
      use_llm_judge: false,
    },
    on_fail: "block",
  }),
  RestrictToTopic: () => ({
    name: "RestrictToTopic",
    enabled: true,
    params: { topics: [] as string[] },
    on_fail: "block",
  }),
  NoRefusal: () => ({
    name: "NoRefusal",
    enabled: true,
    params: {},
    on_fail: "block",
  }),
  ValidLength: () => ({
    name: "ValidLength",
    enabled: true,
    params: { min_chars: 1, max_chars: 32000 },
    on_fail: "block",
  }),
}

export const GUARDRAILS_VALIDATOR_CATALOG: GuardrailsValidatorMeta[] = [
  {
    name: "DocumentFormat",
    title: "DocumentFormat",
    description: "Ingested file format policy (extensions, MIME, size, magic bytes). Use with document-ingestion API.",
  },
  {
    name: "BanList",
    title: "BanList",
    description: "Block or flag banned terms (fuzzy match optional).",
  },
  {
    name: "DetectPII",
    title: "DetectPII",
    description: "Detect personally identifiable information; can redact on fix.",
  },
  {
    name: "ToxicLanguage",
    title: "ToxicLanguage",
    description: "LLM-judged toxicity using your judge model.",
  },
  {
    name: "CompetitorCheck",
    title: "CompetitorCheck",
    description: "Substring and optional LLM check for competitor mentions.",
  },
  {
    name: "RestrictToTopic",
    title: "RestrictToTopic",
    description: "Require user text to stay within permitted topics.",
  },
  {
    name: "NoRefusal",
    title: "NoRefusal",
    description: "Reject responses that refuse to answer.",
  },
  {
    name: "ValidLength",
    title: "ValidLength",
    description: "Enforce min/max character length.",
  },
]

export const makeGuardrailsValidatorItem = (name: string): GuardrailsValidatorItem => {
  const t = templates[name]
  if (t) {
    return t()
  }
  return {
    name,
    enabled: true,
    params: {},
    on_fail: "block",
  }
}

/** Merge saved row with catalog defaults so missing params get sensible defaults. */
export const enrichGuardrailsValidator = (v: GuardrailsValidatorItem): GuardrailsValidatorItem => {
  const tmpl = makeGuardrailsValidatorItem(v.name)
  return {
    ...tmpl,
    ...v,
    params: { ...tmpl.params, ...v.params },
  }
}
