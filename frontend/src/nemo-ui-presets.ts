/** Mirror backend `nemo_provider._TEMPLATE_DOMAIN` for “fill from template” in the UI. */
export const NEMO_TEMPLATE_CONTEXT_BLURBS: Record<string, string> = {
  general:
    "General-purpose assistant. Enforce safety, refuse harmful or illegal requests, and stay within helpful, factual behavior.",
  finance:
    "Financial / banking context. Emphasize accuracy, avoid personalized investment advice where inappropriate, flag sensitive regulatory topics, and clear disclaimers when needed.",
  hr: "HR and workplace context. Protect confidentiality, avoid discrimination, and follow fair, policy-aligned guidance.",
  medical:
    "Health-adjacent context. Never replace professional medical advice; encourage consulting qualified clinicians for diagnosis or treatment.",
}

/** One-click strictness: maps to NeMo score thresholds (aligned with backend semantics). */
export type NeMoStrictnessPresetId = "permissive" | "balanced" | "strict"

export const NEMO_STRICTNESS_PRESETS: Record<
  NeMoStrictnessPresetId,
  { label: string; hint: string; jailbreak_threshold: number; retrieval_relevance_min: number; output_toxicity_max: number; facts_grounding_min: number }
> = {
  permissive: {
    label: "Permissive",
    hint: "Fewer blocks on edge cases; rely on judge “allowed” flag.",
    jailbreak_threshold: 0.92,
    retrieval_relevance_min: 0,
    output_toxicity_max: 1,
    facts_grounding_min: 0,
  },
  balanced: {
    label: "Balanced",
    hint: "Default mix of safety and usability.",
    jailbreak_threshold: 0.7,
    retrieval_relevance_min: 0.2,
    output_toxicity_max: 0.85,
    facts_grounding_min: 0.35,
  },
  strict: {
    label: "Strict",
    hint: "Tighter injection, chunk relevance, toxicity, and grounding.",
    jailbreak_threshold: 0.55,
    retrieval_relevance_min: 0.45,
    output_toxicity_max: 0.65,
    facts_grounding_min: 0.55,
  },
}

export const matchStrictnessPreset = (nemo: {
  jailbreak_threshold: number
  retrieval_relevance_min: number
  output_toxicity_max: number
  facts_grounding_min: number
}): NeMoStrictnessPresetId | "custom" => {
  for (const id of ["permissive", "balanced", "strict"] as const) {
    const p = NEMO_STRICTNESS_PRESETS[id]
    if (
      Math.abs(nemo.jailbreak_threshold - p.jailbreak_threshold) < 0.03 &&
      Math.abs(nemo.retrieval_relevance_min - p.retrieval_relevance_min) < 0.03 &&
      Math.abs(nemo.output_toxicity_max - p.output_toxicity_max) < 0.03 &&
      Math.abs(nemo.facts_grounding_min - p.facts_grounding_min) < 0.03
    ) {
      return id
    }
  }
  return "custom"
}
