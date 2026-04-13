import type { GuardrailsValidatorItem } from "./types"

/** Default rows (hub-aligned names). Merge with saved configs so empty API arrays still show all validators. */
export const buildDefaultValidators = (): GuardrailsValidatorItem[] => [
  {
    name: "BanList",
    enabled: false,
    params: { banned_words: [] as string[], max_l_dist: 1 },
    on_fail: "block",
  },
  {
    name: "DetectPII",
    enabled: false,
    params: { pii_entities: "pii" },
    on_fail: "fix",
  },
  {
    name: "ToxicLanguage",
    enabled: false,
    params: { threshold: 0.5, validation_method: "full_text" },
    on_fail: "block",
  },
  {
    name: "CompetitorCheck",
    enabled: false,
    params: {
      competitors: [] as string[],
      substring_match: true,
      use_llm_judge: false,
    },
    on_fail: "block",
  },
  {
    name: "RestrictToTopic",
    enabled: false,
    params: { topics: [] as string[] },
    on_fail: "block",
  },
  {
    name: "NoRefusal",
    enabled: false,
    params: {},
    on_fail: "block",
  },
  {
    name: "ValidLength",
    enabled: false,
    params: { min_chars: 1, max_chars: 32000 },
    on_fail: "block",
  },
]

export const mergeValidatorDefaults = (saved: GuardrailsValidatorItem[]): GuardrailsValidatorItem[] => {
  const defaults = buildDefaultValidators()
  const byName = new Map(saved.map((v) => [v.name, v]))
  const merged = defaults.map((d) => {
    const s = byName.get(d.name)
    if (!s) {
      return d
    }
    return {
      ...d,
      ...s,
      params: { ...d.params, ...s.params },
    }
  })
  const extra = saved.filter((v) => !defaults.some((d) => d.name === v.name))
  return [...merged, ...extra]
}
