export const PROFILE_VALIDATE_ROUTE_KEYS = ["input", "retrieval", "context", "output", "full"] as const

export type ProfileValidateRouteKey = (typeof PROFILE_VALIDATE_ROUTE_KEYS)[number]

export const isProfileValidateRouteKey = (v: string): v is ProfileValidateRouteKey =>
  (PROFILE_VALIDATE_ROUTE_KEYS as readonly string[]).includes(v)
