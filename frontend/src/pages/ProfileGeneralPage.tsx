import { useEffect, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { apiGet, apiPut } from "../api/client"
import { createEmptyProfileConfig, mergeLoadedProfileConfig } from "../lib/profile-config-defaults"
import { PageHeader } from "../components/PageHeader"
import type { ProfileConfig, ProfileRead } from "../types"

export const ProfileGeneralPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [cfg, setCfg] = useState<ProfileConfig>(createEmptyProfileConfig())
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [domain, setDomain] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    const load = async () => {
      try {
        const p = await apiGet<ProfileRead>(`/profiles/${id}`)
        setProfile(p)
        setCfg(mergeLoadedProfileConfig(p.config))
        setName(p.name)
        setDescription(p.description ?? "")
        setDomain(p.domain_label ?? "")
      } catch (e) {
        setError(e instanceof Error ? e.message : "Load failed")
      }
    }
    void load()
  }, [id])

  const handleSave = async (goEndpoints: boolean) => {
    if (!id) {
      return
    }
    setError(null)
    try {
      await apiPut<ProfileRead>(`/profiles/${id}`, {
        name,
        description,
        domain_label: domain,
        config: cfg,
      })
      const p = await apiGet<ProfileRead>(`/profiles/${id}`)
      setProfile(p)
      if (goEndpoints) {
        navigate(`/profiles/${id}/endpoints`)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    }
  }

  if (!id) {
    return <p className="text-danger">Missing profile id</p>
  }

  return (
    <div className="space-y-8 pb-28 md:pb-8">
      <PageHeader
        eyebrow="Profile"
        title={name || "Untitled profile"}
        subtitle="Name, description, and domain. Save, then configure validation endpoints on the dashboard."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/" className="pg-btn-secondary text-sm py-2">
              All profiles
            </Link>
            <Link to={`/profiles/${id}/endpoints`} className="pg-btn-primary text-sm py-2">
              Endpoint dashboard
            </Link>
          </div>
        }
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      <section className="pg-card p-6 space-y-5 max-w-xl animate-[var(--animate-pg-in)]">
        <h2 className="font-display text-lg font-semibold text-ink">General</h2>
        <label className="block text-sm font-medium text-ink-muted">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} className="pg-input mt-1.5" />
        </label>
        <label className="block text-sm font-medium text-ink-muted">
          Description
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} className="pg-textarea mt-1.5" />
        </label>
        <label className="block text-sm font-medium text-ink-muted">
          Domain / use case
          <input value={domain} onChange={(e) => setDomain(e.target.value)} className="pg-input mt-1.5" />
        </label>
        <label className="flex items-center gap-3 text-sm text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={cfg.short_circuit}
            onChange={(e) => setCfg({ ...cfg, short_circuit: e.target.checked })}
            className="h-4 w-4 rounded border-line bg-surface-0 text-brand focus:ring-brand/40"
          />
          Short-circuit on first violation
        </label>
      </section>

      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-line/90 bg-surface-0/95 px-4 py-3 backdrop-blur-md md:static md:z-0 md:border-0 md:bg-transparent md:backdrop-blur-none md:px-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleSave(false)} className="pg-btn-secondary text-sm">
              Save
            </button>
            <button type="button" onClick={() => void handleSave(true)} className="pg-btn-primary text-sm">
              Save & go to endpoints
            </button>
          </div>
          {profile?.status === "published" ? (
            <p className="text-xs text-ink-muted hidden sm:block">
              Status: <span className="text-ink font-medium">published</span> · v{profile.version}
            </p>
          ) : (
            <p className="text-xs text-ink-muted hidden sm:block">
              Draft — publish from the Endpoint dashboard when ready.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}
