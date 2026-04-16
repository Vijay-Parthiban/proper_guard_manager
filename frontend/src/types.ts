export type ProfileSummary = {
  id: string
  name: string
  status: string
  version: number
  updated_at: string
}

export type ModelSelection = {
  main_model_id: string | null
  judge_model_id: string | null
  llm_guard_model_id: string | null
}

export type GuardrailsValidatorItem = {
  name: string
  enabled: boolean
  params: Record<string, unknown>
  on_fail: string
}

export type GuardrailsAIConfig = {
  enabled: boolean
  validators: GuardrailsValidatorItem[]
}

export type LlmGuardScannerItem = {
  name: string
  enabled: boolean
  params: Record<string, unknown>
}

export type LlmGuardConfig = {
  enabled: boolean
  run_on_input: boolean
  run_on_output: boolean
  fail_fast: boolean
  token_limit: number
  injection_threshold: number
  toxicity_input_threshold: number
  toxicity_output_threshold: number
  input_scanners: LlmGuardScannerItem[]
  output_scanners: LlmGuardScannerItem[]
  output_include_sources_in_prompt: boolean
}

/** null/undefined list = use all enabled in profile; [] = run none for that layer (legacy name picks only). */
export type EndpointFrameworkSelection = {
  enabled?: boolean
  guardrails_input_stages?: string[] | null
  guardrails_output_stage?: string[] | null
  llm_guard_input_scanners?: string[] | null
  llm_guard_output_scanners?: string[] | null
  /** When set (including []), input Guardrails validators for this route only — full rows. */
  guardrails_input_validators?: GuardrailsValidatorItem[] | null
  /** When set (including []), output Guardrails validators for this route only. */
  guardrails_output_validators?: GuardrailsValidatorItem[] | null
  llm_guard_input_items?: LlmGuardScannerItem[] | null
  llm_guard_output_items?: LlmGuardScannerItem[] | null
  /** When set, overrides LiteLLM model ids for this route only. */
  models?: ModelSelection | null
}

export type EndpointFrameworkConfig = {
  input?: EndpointFrameworkSelection
  retrieval?: EndpointFrameworkSelection
  context?: EndpointFrameworkSelection
  output?: EndpointFrameworkSelection
  full?: EndpointFrameworkSelection
  document_ingestion?: EndpointFrameworkSelection
  ingestion_chunk?: EndpointFrameworkSelection
}

export type ProfileConfig = {
  default_on_fail: string
  short_circuit: boolean
  collect_all_violations: boolean
  models: ModelSelection
  guardrails_ai: GuardrailsAIConfig
  llm_guard: LlmGuardConfig
  endpoint_framework?: EndpointFrameworkConfig
}

export type ProfileRead = {
  id: string
  name: string
  description: string | null
  domain_label: string | null
  status: string
  version: number
  config: ProfileConfig
  endpoint_token: string | null
  created_at: string
  updated_at: string
}

export type LiteLLMModel = {
  id: string
  object?: string
  owned_by?: string | null
  provider: string
}

export type ModelsResponse = {
  data: LiteLLMModel[]
}
