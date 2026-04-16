import { cloneEndpointFrameworkConfig } from "./endpoint-framework-clone"
import { migrateEndpointEmbeddedLibraries } from "./migrate-endpoint-embedded"
import { enrichGuardrailsValidator } from "../guardrails-registry"
import { syncFrameworkStackFlags } from "./framework-stack-sync"
import type { ProfileConfig } from "../types"

export const createEmptyProfileConfig = (): ProfileConfig =>
  syncFrameworkStackFlags({
    default_on_fail: "block",
    short_circuit: true,
    collect_all_violations: false,
    models: { main_model_id: null, judge_model_id: null, llm_guard_model_id: null },
    guardrails_ai: { enabled: false, validators: [] },
    llm_guard: {
      enabled: false,
      run_on_input: true,
      run_on_output: true,
      fail_fast: true,
      token_limit: 4096,
      injection_threshold: 0.92,
      toxicity_input_threshold: 0.5,
      toxicity_output_threshold: 0.7,
      input_scanners: [],
      output_scanners: [],
      output_include_sources_in_prompt: false,
    },
    endpoint_framework: {},
  })

export const mergeLoadedProfileConfig = (p: ProfileConfig): ProfileConfig => {
  const base = createEmptyProfileConfig()
  const merged: ProfileConfig = {
    ...base,
    ...p,
    models: { ...base.models, ...p.models },
    llm_guard: {
      ...base.llm_guard,
      ...p.llm_guard,
      input_scanners: p.llm_guard.input_scanners ?? [],
      output_scanners: p.llm_guard.output_scanners ?? [],
    },
    guardrails_ai: {
      ...base.guardrails_ai,
      ...p.guardrails_ai,
      validators: (p.guardrails_ai?.validators ?? []).map(enrichGuardrailsValidator),
    },
    endpoint_framework: cloneEndpointFrameworkConfig(p.endpoint_framework),
  }
  return syncFrameworkStackFlags(migrateEndpointEmbeddedLibraries(merged))
}
