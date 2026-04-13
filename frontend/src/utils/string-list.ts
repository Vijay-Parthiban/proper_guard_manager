/** Coerce API/legacy string or array params into a clean string list. */
export const normalizeToStringArray = (raw: unknown): string[] => {
  if (Array.isArray(raw)) {
    return raw.map(String).map((s) => s.trim()).filter(Boolean)
  }
  if (typeof raw === "string") {
    return raw
      .split(/[\n,]+/)
      .map((s) => s.trim())
      .filter(Boolean)
  }
  return []
}
