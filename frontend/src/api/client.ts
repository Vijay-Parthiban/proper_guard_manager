/**
 * Empty string in .env (`VITE_API_BASE_URL=`) is not nullish, so `??` would leave base ""
 * and produce relative URLs → browser calls the Vite dev server (405 on DELETE).
 */
const apiBase = (() => {
  const raw = import.meta.env.VITE_API_BASE_URL
  if (typeof raw === "string" && raw.trim() !== "") {
    return raw.trim().replace(/\/$/, "")
  }
  return "http://localhost:8000"
})()

/** Resolved backend origin (always absolute) for display and fetch helpers. */
export const apiBaseUrl = apiBase

export const apiUrl = (path: string) => `${apiBase}${path.startsWith("/") ? path : `/${path}`}`

export const apiGet = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const r = await fetch(apiUrl(path), {
    ...init,
    cache: "no-store",
    headers: { Accept: "application/json", ...init?.headers },
  })
  if (!r.ok) {
    const t = await r.text()
    throw new Error(t || r.statusText)
  }
  return r.json() as Promise<T>
}

export const apiPost = async <T>(path: string, body: unknown, init?: RequestInit): Promise<T> => {
  const r = await fetch(apiUrl(path), {
    method: "POST",
    ...init,
    headers: { "Content-Type": "application/json", Accept: "application/json", ...init?.headers },
    body: JSON.stringify(body),
  })
  if (!r.ok) {
    const t = await r.text()
    throw new Error(t || r.statusText)
  }
  return r.json() as Promise<T>
}

/** POST with empty or JSON body; 204 No Content (no JSON body). */
export const apiPostNoContent = async (path: string, body: unknown = {}, init?: RequestInit): Promise<void> => {
  const r = await fetch(apiUrl(path), {
    method: "POST",
    ...init,
    cache: "no-store",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...init?.headers },
    body: JSON.stringify(body),
  })
  if (!r.ok) {
    const t = await r.text()
    throw new Error(t || r.statusText)
  }
}

export const apiPut = async <T>(path: string, body: unknown, init?: RequestInit): Promise<T> => {
  const r = await fetch(apiUrl(path), {
    method: "PUT",
    ...init,
    headers: { "Content-Type": "application/json", Accept: "application/json", ...init?.headers },
    body: JSON.stringify(body),
  })
  if (!r.ok) {
    const t = await r.text()
    throw new Error(t || r.statusText)
  }
  return r.json() as Promise<T>
}

export const apiDelete = async (path: string, init?: RequestInit): Promise<void> => {
  const r = await fetch(apiUrl(path), {
    method: "DELETE",
    ...init,
    headers: { Accept: "application/json", ...init?.headers },
  })
  if (!r.ok) {
    const t = await r.text()
    throw new Error(t || r.statusText)
  }
}

/**
 * Delete a profile: try DELETE, then POST /profiles/{id}/delete, then POST /profiles/delete with body.
 * Some stacks return 405 on DELETE and 404 on nested POST (proxy path rules); the flat POST avoids both.
 */
export const deleteProfile = async (id: string): Promise<void> => {
  const basePath = `/profiles/${id}`
  const r = await fetch(apiUrl(basePath), {
    method: "DELETE",
    headers: { Accept: "application/json" },
    cache: "no-store",
  })
  if (r.ok) {
    return
  }
  if (r.status === 405) {
    try {
      await apiPostNoContent(`${basePath}/delete`, {})
      return
    } catch {
      await apiPostNoContent("/profiles/delete", { profile_id: id })
      return
    }
  }
  const t = await r.text()
  throw new Error(t || r.statusText)
}
