import { PROFILE_VALIDATE_ROUTE_KEYS } from "../constants/validate-routes"
import { cloneEndpointFrameworkConfig } from "./endpoint-framework-clone"
import type { ProfileConfig } from "../types"

const anyEmbeddedGuardrailsEnabled = (cfg: ProfileConfig): boolean =>
  PROFILE_VALIDATE_ROUTE_KEYS.some((k) => {
    const s = cfg.endpoint_framework?.[k]
    if (!s) {
      return false
    }
    const a = s.guardrails_input_validators ?? []
    const b = s.guardrails_output_validators ?? []
    return [...a, ...b].some((v) => v.enabled)
  })

const anyEmbeddedLlmEnabled = (cfg: ProfileConfig): boolean =>
  PROFILE_VALIDATE_ROUTE_KEYS.some((k) => {
    const s = cfg.endpoint_framework?.[k]
    if (!s) {
      return false
    }
    const a = s.llm_guard_input_items ?? []
    const b = s.llm_guard_output_items ?? []
    return [...a, ...b].some((x) => x.enabled)
  })

/** Derive stack flags from per-route embedded rows and legacy profile libraries. */
export const syncFrameworkStackFlags = (cfg: ProfileConfig): ProfileConfig => {
  const guardrailsFromLibrary =
    cfg.guardrails_ai.validators.length > 0 && cfg.guardrails_ai.validators.some((v) => v.enabled)
  const guardrailsEnabled = anyEmbeddedGuardrailsEnabled(cfg) || guardrailsFromLibrary

  const hasLlmLibrary =
    cfg.llm_guard.input_scanners.length > 0 || cfg.llm_guard.output_scanners.length > 0
  const llmFromLibrary =
    hasLlmLibrary &&
    (cfg.llm_guard.input_scanners.some((s) => s.enabled) ||
      cfg.llm_guard.output_scanners.some((s) => s.enabled))
  const llmEnabled = anyEmbeddedLlmEnabled(cfg) || llmFromLibrary

  return {
    ...cfg,
    guardrails_ai: { ...cfg.guardrails_ai, enabled: guardrailsEnabled },
    llm_guard: { ...cfg.llm_guard, enabled: llmEnabled },
    /** Fresh tree on every sync so route rows never retain shared refs across endpoints. */
    endpoint_framework: cloneEndpointFrameworkConfig(cfg.endpoint_framework),
  }
}
