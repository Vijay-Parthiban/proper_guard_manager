export const PROFILE_VALIDATE_ROUTE_KEYS = [
  "input",
  "retrieval",
  "context",
  "output",
  "full",
  "document_ingestion",
  "ingestion_chunk",
] as const

/** Routes used by offline evaluation when ``stage`` is ``input`` (subset of profile validate API). */
export const EVAL_INPUT_ROUTE_KEYS = [
  "input",
  "retrieval",
  "ingestion_chunk",
  "context",
  "full",
  "document_ingestion",
] as const

/** Routes used by offline evaluation when ``stage`` is ``output``. */
export const EVAL_OUTPUT_ROUTE_KEYS = ["output", "full"] as const

export type ProfileValidateRouteKey = (typeof PROFILE_VALIDATE_ROUTE_KEYS)[number]

export const isProfileValidateRouteKey = (v: string): v is ProfileValidateRouteKey =>
  (PROFILE_VALIDATE_ROUTE_KEYS as readonly string[]).includes(v)
