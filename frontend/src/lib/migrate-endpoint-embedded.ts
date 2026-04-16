import { PROFILE_VALIDATE_ROUTE_KEYS, type ProfileValidateRouteKey } from "../constants/validate-routes"
import { enrichGuardrailsValidator } from "../guardrails-registry"
import type {
  EndpointFrameworkConfig,
  EndpointFrameworkSelection,
  GuardrailsValidatorItem,
  LlmGuardScannerItem,
  ModelSelection,
  ProfileConfig,
} from "../types"

const cloneGr = (v: GuardrailsValidatorItem): GuardrailsValidatorItem =>
  enrichGuardrailsValidator(JSON.parse(JSON.stringify(v)) as GuardrailsValidatorItem)

const cloneLlm = (s: LlmGuardScannerItem): LlmGuardScannerItem =>
  JSON.parse(JSON.stringify(s)) as LlmGuardScannerItem

const filterGrAllButDoc = (validators: GuardrailsValidatorItem[]): GuardrailsValidatorItem[] =>
  validators.filter((v) => v.enabled && v.name !== "DocumentFormat").map(cloneGr)

const filterGrByNames = (validators: GuardrailsValidatorItem[], names: string[]): GuardrailsValidatorItem[] => {
  const set = new Set(names)
  return validators.filter((v) => v.enabled && set.has(v.name)).map(cloneGr)
}

const legacyContextInputGuardrails = (cfg: ProfileConfig, sel: EndpointFrameworkSelection): GuardrailsValidatorItem[] => {
  if (sel.guardrails_input_stages != null) {
    return filterGrByNames(cfg.guardrails_ai.validators, sel.guardrails_input_stages)
  }
  return cfg.guardrails_ai.validators.filter((v) => v.enabled && v.name === "DetectPII").map(cloneGr)
}

const legacyDocumentIngestionInputGr = (cfg: ProfileConfig, sel: EndpointFrameworkSelection): GuardrailsValidatorItem[] => {
  let names = sel.guardrails_input_stages
  if (names === undefined || names === null) {
    names = ["DocumentFormat"]
  }
  if (names.length === 0) {
    return []
  }
  return filterGrByNames(cfg.guardrails_ai.validators, names)
}

const legacyGenericInputGuardrails = (cfg: ProfileConfig, sel: EndpointFrameworkSelection): GuardrailsValidatorItem[] => {
  const stages = sel.guardrails_input_stages
  if (stages === undefined || stages === null) {
    return filterGrAllButDoc(cfg.guardrails_ai.validators)
  }
  if (stages.length === 0) {
    return []
  }
  return filterGrByNames(cfg.guardrails_ai.validators, stages)
}

const legacyOutputGuardrails = (
  cfg: ProfileConfig,
  sel: EndpointFrameworkSelection,
  key: ProfileValidateRouteKey,
): GuardrailsValidatorItem[] => {
  if (key !== "output" && key !== "full") {
    return []
  }
  const stages = sel.guardrails_output_stage
  if (stages === undefined || stages === null) {
    return filterGrAllButDoc(cfg.guardrails_ai.validators)
  }
  if (stages.length === 0) {
    return []
  }
  return filterGrByNames(cfg.guardrails_ai.validators, stages)
}

const legacyInputLlm = (cfg: ProfileConfig, sel: EndpointFrameworkSelection, key: ProfileValidateRouteKey): LlmGuardScannerItem[] => {
  if (key === "output") {
    return []
  }
  const n = sel.llm_guard_input_scanners
  if (n === undefined || n === null) {
    return cfg.llm_guard.input_scanners.filter((s) => s.enabled).map(cloneLlm)
  }
  if (n.length === 0) {
    return []
  }
  const set = new Set(n)
  return cfg.llm_guard.input_scanners.filter((s) => s.enabled && set.has(s.name)).map(cloneLlm)
}

const legacyOutputLlm = (cfg: ProfileConfig, sel: EndpointFrameworkSelection, key: ProfileValidateRouteKey): LlmGuardScannerItem[] => {
  if (key !== "output" && key !== "full") {
    return []
  }
  const n = sel.llm_guard_output_scanners
  if (n === undefined || n === null) {
    return cfg.llm_guard.output_scanners.filter((s) => s.enabled).map(cloneLlm)
  }
  if (n.length === 0) {
    return []
  }
  const set = new Set(n)
  return cfg.llm_guard.output_scanners.filter((s) => s.enabled && set.has(s.name)).map(cloneLlm)
}

const selectionNeedsMigration = (sel: EndpointFrameworkSelection | undefined): boolean => {
  if (!sel) {
    return true
  }
  return (
    sel.guardrails_input_validators === undefined ||
    sel.guardrails_output_validators === undefined ||
    sel.llm_guard_input_items === undefined ||
    sel.llm_guard_output_items === undefined
  )
}

const endpointFrameworkFullyEmbedded = (fw: EndpointFrameworkConfig | undefined): boolean =>
  PROFILE_VALIDATE_ROUTE_KEYS.every((key) => !selectionNeedsMigration(fw?.[key]))

const cloneModels = (m: ModelSelection): ModelSelection => JSON.parse(JSON.stringify(m)) as ModelSelection

const modelsAreEmpty = (m: ModelSelection | undefined) =>
  !m || (!m.main_model_id && !m.judge_model_id && !m.llm_guard_model_id)

/**
 * One-time style expansion: copy legacy profile-wide validator/scanner libraries into each HTTP route
 * as self-contained rows, then clear the profile-level lists so endpoint editors do not share one library.
 */
export const migrateEndpointEmbeddedLibraries = (cfg: ProfileConfig): ProfileConfig => {
  const fw = cfg.endpoint_framework ?? {}
  const fully = endpointFrameworkFullyEmbedded(fw)
  const hasGlobals =
    (cfg.guardrails_ai.validators?.length ?? 0) > 0 ||
    (cfg.llm_guard.input_scanners?.length ?? 0) > 0 ||
    (cfg.llm_guard.output_scanners?.length ?? 0) > 0

  if (fully && !hasGlobals) {
    return cfg
  }

  if (fully && hasGlobals) {
    return {
      ...cfg,
      guardrails_ai: { ...cfg.guardrails_ai, validators: [] },
      llm_guard: { ...cfg.llm_guard, input_scanners: [], output_scanners: [] },
      models: { main_model_id: null, judge_model_id: null, llm_guard_model_id: null },
    }
  }

  const next: ProfileConfig = {
    ...cfg,
    guardrails_ai: {
      ...cfg.guardrails_ai,
      validators: (cfg.guardrails_ai.validators ?? []).map(enrichGuardrailsValidator),
    },
    llm_guard: {
      ...cfg.llm_guard,
      input_scanners: [...(cfg.llm_guard.input_scanners ?? [])],
      output_scanners: [...(cfg.llm_guard.output_scanners ?? [])],
    },
    endpoint_framework: { ...fw },
  }

  const outFw: EndpointFrameworkConfig = { ...(next.endpoint_framework ?? {}) }

  for (const key of PROFILE_VALIDATE_ROUTE_KEYS) {
    const sel = fw[key] ?? {}
    const merged: EndpointFrameworkSelection = { ...sel }

    const inputGrFn =
      key === "context"
        ? legacyContextInputGuardrails
        : key === "document_ingestion"
          ? legacyDocumentIngestionInputGr
          : key === "output"
            ? () => []
            : legacyGenericInputGuardrails

    if (merged.guardrails_input_validators === undefined) {
      merged.guardrails_input_validators = inputGrFn(next, sel)
    }
    if (merged.guardrails_output_validators === undefined) {
      merged.guardrails_output_validators = legacyOutputGuardrails(next, sel, key)
    }
    if (merged.llm_guard_input_items === undefined) {
      merged.llm_guard_input_items = legacyInputLlm(next, sel, key)
    }
    if (merged.llm_guard_output_items === undefined) {
      merged.llm_guard_output_items = legacyOutputLlm(next, sel, key)
    }

    if (merged.models === undefined && !modelsAreEmpty(next.models)) {
      merged.models = cloneModels(next.models)
    }

    outFw[key] = merged
  }

  next.endpoint_framework = outFw
  next.guardrails_ai = { ...next.guardrails_ai, validators: [] }
  next.llm_guard = {
    ...next.llm_guard,
    input_scanners: [],
    output_scanners: [],
  }
  if (!modelsAreEmpty(next.models)) {
    next.models = { main_model_id: null, judge_model_id: null, llm_guard_model_id: null }
  }
  return next
}
