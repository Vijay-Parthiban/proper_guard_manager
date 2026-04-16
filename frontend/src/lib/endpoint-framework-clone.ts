import type { EndpointFrameworkConfig, EndpointFrameworkSelection } from "../types"

/** Clone string list fields used in framework selection (undefined / null preserved). */
const cloneStrList = (v: string[] | null | undefined): string[] | null | undefined => {
  if (v === undefined) return undefined
  if (v === null) return null
  return [...v]
}

const cloneJson = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T

/**
 * Deep-clone one route's selection so Guardrails / LLM Guard rows and name lists are never
 * shared by reference across endpoints.
 */
export const cloneEndpointFrameworkSelection = (
  s: EndpointFrameworkSelection | undefined,
): EndpointFrameworkSelection => {
  if (!s) return {}
  return {
    enabled: s.enabled,
    guardrails_input_stages: cloneStrList(s.guardrails_input_stages),
    guardrails_output_stage: cloneStrList(s.guardrails_output_stage),
    llm_guard_input_scanners: cloneStrList(s.llm_guard_input_scanners),
    llm_guard_output_scanners: cloneStrList(s.llm_guard_output_scanners),
    guardrails_input_validators:
      s.guardrails_input_validators === undefined
        ? undefined
        : s.guardrails_input_validators === null
          ? null
          : cloneJson(s.guardrails_input_validators),
    guardrails_output_validators:
      s.guardrails_output_validators === undefined
        ? undefined
        : s.guardrails_output_validators === null
          ? null
          : cloneJson(s.guardrails_output_validators),
    llm_guard_input_items:
      s.llm_guard_input_items === undefined
        ? undefined
        : s.llm_guard_input_items === null
          ? null
          : cloneJson(s.llm_guard_input_items),
    llm_guard_output_items:
      s.llm_guard_output_items === undefined
        ? undefined
        : s.llm_guard_output_items === null
          ? null
          : cloneJson(s.llm_guard_output_items),
    models:
      s.models === undefined
        ? undefined
        : s.models === null
          ? null
          : cloneJson(s.models),
  }
}

/** Clone the full per-route map so each route owns its selection object. */
export const cloneEndpointFrameworkConfig = (fw: EndpointFrameworkConfig | undefined): EndpointFrameworkConfig => {
  if (!fw) return {}
  const out: EndpointFrameworkConfig = {}
  for (const key of Object.keys(fw) as (keyof EndpointFrameworkConfig)[]) {
    const sel = fw[key]
    if (sel !== undefined) {
      out[key] = cloneEndpointFrameworkSelection(sel)
    }
  }
  return out
}
