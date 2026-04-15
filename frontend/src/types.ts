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

export type ProfileConfig = {
  default_on_fail: string
  short_circuit: boolean
  collect_all_violations: boolean
  models: ModelSelection
  guardrails_ai: GuardrailsAIConfig
  llm_guard: LlmGuardConfig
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
