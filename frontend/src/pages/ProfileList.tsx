import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { apiGet, apiPost, deleteProfile } from "../api/client"
import type { ProfileSummary } from "../types"

export const ProfileList = () => {
  const [profiles, setProfiles] = useState<ProfileSummary[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const data = await apiGet<ProfileSummary[]>("/profiles")
      setProfiles(data)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleCreate = async () => {
    try {
      const created = await apiPost<{ id: string }>("/profiles", {
        name: "New profile",
        description: "",
        domain_label: "",
      })
      window.location.href = `/profiles/${created.id}/edit`
    } catch (e) {
      setError(e instanceof Error ? e.message : "Create failed")
    }
  }

  const handleDelete = async (id: string, name: string) => {
    const ok = window.confirm(`Delete profile “${name}”? This cannot be undone.`)
    if (!ok) {
      return
    }
    setError(null)
    try {
      await deleteProfile(id)
      setProfiles((prev) => prev.filter((p) => p.id !== id))
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : "Delete failed")
      await load()
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-4">
        <h1 className="text-2xl font-semibold">Profiles</h1>
        <button
          type="button"
          onClick={handleCreate}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-400"
        >
          New profile
        </button>
      </div>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {loading ? (
        <p className="text-slate-500">Loading…</p>
      ) : (
        <ul className="divide-y divide-slate-800 rounded-lg border border-slate-800 overflow-hidden">
          {profiles.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-4 px-4 py-3 bg-slate-900/40 hover:bg-slate-900/70">
              <div className="min-w-0 flex-1">
                <Link to={`/profiles/${p.id}/edit`} className="font-medium text-emerald-300 hover:underline">
                  {p.name}
                </Link>
                <div className="text-xs text-slate-500 mt-1">
                  v{p.version} · {p.status} · {new Date(p.updated_at).toLocaleString()}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs px-2 py-1 rounded ${
                    p.status === "published"
                      ? "bg-emerald-900/60 text-emerald-300"
                      : p.status === "draft"
                        ? "bg-amber-900/50 text-amber-200"
                        : "bg-slate-700 text-slate-300"
                  }`}
                >
                  {p.status}
                </span>
                <button
                  type="button"
                  onClick={() => handleDelete(p.id, p.name)}
                  className="text-xs px-2 py-1 rounded border border-red-900/60 text-red-300 hover:bg-red-950/50 focus:outline-none focus:ring-2 focus:ring-red-500/60"
                  aria-label={`Delete profile ${p.name}`}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
          {profiles.length === 0 && <li className="px-4 py-6 text-slate-500 text-sm">No profiles yet.</li>}
        </ul>
      )}
    </div>
  )
}
