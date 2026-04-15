import type { ProfileConfig } from "../types"

/** Derive stack flags from configured validators/scanners (no separate toggles in UI). */
export const syncFrameworkStackFlags = (cfg: ProfileConfig): ProfileConfig => {
  const guardrailsEnabled =
    cfg.guardrails_ai.validators.length > 0 &&
    cfg.guardrails_ai.validators.some((v) => v.enabled)
  const hasLlmScanners =
    cfg.llm_guard.input_scanners.length > 0 || cfg.llm_guard.output_scanners.length > 0
  const llmEnabled =
    hasLlmScanners &&
    (cfg.llm_guard.input_scanners.some((s) => s.enabled) ||
      cfg.llm_guard.output_scanners.some((s) => s.enabled))

  return {
    ...cfg,
    guardrails_ai: { ...cfg.guardrails_ai, enabled: guardrailsEnabled },
    llm_guard: { ...cfg.llm_guard, enabled: llmEnabled },
  }
}
