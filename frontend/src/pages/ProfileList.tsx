import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { apiGet, apiPost, deleteProfile } from "../api/client"
import { PageHeader } from "../components/PageHeader"
import type { ProfileSummary } from "../types"

export const ProfileList = () => {
  const navigate = useNavigate()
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
      navigate(`/profiles/${created.id}/general`)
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
    <div className="space-y-8">
      <PageHeader
        eyebrow="Profiles"
        title="Safety profiles"
        subtitle="Create a profile, wire Guardrails AI and LLM Guard, assign models, then publish to get validation endpoints."
        actions={
          <button type="button" onClick={() => void handleCreate()} className="pg-btn-primary">
            New profile
          </button>
        }
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="pg-card px-6 py-16 text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
          <p className="mt-4 text-sm text-ink-muted">Loading profiles…</p>
        </div>
      ) : profiles.length === 0 ? (
        <div className="pg-card pg-card-interactive relative overflow-hidden px-8 py-14 text-center">
          <div
            className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-brand/15 blur-3xl animate-[pg-glow-pulse_4s_ease-in-out_infinite]"
            aria-hidden
          />
          <p className="font-display text-xl font-semibold text-ink">No profiles yet</p>
          <p className="mt-2 max-w-md mx-auto text-sm text-ink-muted leading-relaxed">
            Start with a draft profile. You can tune validators, connect models from the browser, and publish when you are ready.
          </p>
          <button type="button" onClick={() => void handleCreate()} className="pg-btn-primary mt-8">
            Create your first profile
          </button>
        </div>
      ) : (
        <ul className="pg-stagger space-y-3" role="list">
          {profiles.map((p) => (
            <li
              key={p.id}
              className="pg-card pg-card-interactive flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <Link
                  to={`/profiles/${p.id}/general`}
                  className="font-display text-lg font-semibold text-ink hover:text-brand transition-colors"
                >
                  {p.name}
                </Link>
                <p className="font-mono text-xs text-ink-muted">
                  v{p.version} · {p.status} · updated {new Date(p.updated_at).toLocaleString()}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    p.status === "published"
                      ? "bg-aegean/15 text-aegean"
                      : p.status === "draft"
                        ? "bg-warn/15 text-warn"
                        : "bg-surface-3 text-ink-muted"
                  }`}
                >
                  {p.status}
                </span>
                <Link to={`/profiles/${p.id}/general`} className="pg-btn-ghost text-xs py-2">
                  General
                </Link>
                {p.status === "published" ? (
                  <Link to={`/profiles/${p.id}/endpoints`} className="pg-btn-secondary text-xs py-2">
                    Endpoints
                  </Link>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleDelete(p.id, p.name)}
                  className="pg-btn-danger text-xs py-2"
                  aria-label={`Delete profile ${p.name}`}
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
