import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { apiGet, apiPost, apiPut } from "../api/client"
import { PROFILE_VALIDATE_ROUTE_KEYS, type ProfileValidateRouteKey } from "../constants/validate-routes"
import { cloneEndpointFrameworkConfig, cloneEndpointFrameworkSelection } from "../lib/endpoint-framework-clone"
import { createEmptyProfileConfig, mergeLoadedProfileConfig } from "../lib/profile-config-defaults"
import { syncFrameworkStackFlags } from "../lib/framework-stack-sync"
import { PageHeader } from "../components/PageHeader"
import type { ProfileConfig, ProfileRead } from "../types"

export const ProfileModelsPublishPage = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [cfg, setCfg] = useState<ProfileConfig>(createEmptyProfileConfig())
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [domain, setDomain] = useState("")
  const [models, setModels] = useState<{ id: string; provider: string }[]>([])
  const [error, setError] = useState<string | null>(null)
  const [endpointKey, setEndpointKey] = useState<ProfileValidateRouteKey>("input")

  useEffect(() => {
    if (!id) {
      return
    }
    const load = async () => {
      try {
        const [p, m] = await Promise.all([
          apiGet<ProfileRead>(`/profiles/${id}`),
          apiGet<{ data: { id: string; provider: string }[] }>("/models"),
        ])
        setProfile(p)
        setCfg(mergeLoadedProfileConfig(p.config))
        setName(p.name)
        setDescription(p.description ?? "")
        setDomain(p.domain_label ?? "")
        setModels(m.data ?? [])
      } catch (e) {
        setError(e instanceof Error ? e.message : "Load failed")
      }
    }
    void load()
  }, [id])

  const modelOptions = useMemo(() => models.map((x) => x.id), [models])
  const endpointModels = cfg.endpoint_framework?.[endpointKey]?.models ?? {
    main_model_id: null,
    judge_model_id: null,
    llm_guard_model_id: null,
  }

  const setEndpointModelKey = (key: "main_model_id" | "judge_model_id" | "llm_guard_model_id", value: string) => {
    setCfg((c) => {
      const curSel = cloneEndpointFrameworkSelection(c.endpoint_framework?.[endpointKey])
      const nextSel = cloneEndpointFrameworkSelection({
        ...curSel,
        models: { ...endpointModels, [key]: value || null },
      })
      return syncFrameworkStackFlags({
        ...c,
        endpoint_framework: {
          ...cloneEndpointFrameworkConfig(c.endpoint_framework),
          [endpointKey]: nextSel,
        },
      })
    })
  }

  const handleSaveDraft = async () => {
    if (!id) {
      return
    }
    setError(null)
    try {
      await apiPut<ProfileRead>(`/profiles/${id}`, {
        name,
        description,
        domain_label: domain,
        config: syncFrameworkStackFlags(cfg),
      })
      const p = await apiGet<ProfileRead>(`/profiles/${id}`)
      setProfile(p)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    }
  }

  const handlePublish = async () => {
    if (!id) {
      return
    }
    setError(null)
    try {
      await apiPut<ProfileRead>(`/profiles/${id}`, {
        name,
        description,
        domain_label: domain,
        config: syncFrameworkStackFlags(cfg),
      })
      const p = await apiPost<ProfileRead>(`/profiles/${id}/publish`, {})
      setProfile(p)
      navigate(`/profiles/${id}/endpoints`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed")
    }
  }

  if (!id) {
    return <p className="text-danger">Missing profile id</p>
  }

  return (
    <div className="space-y-8 pb-28 md:pb-8">
      <PageHeader
        eyebrow="Publish"
        title="Models & publish"
        subtitle="Choose LiteLLM models for validators, then publish to issue an API token. Publish is only available on this step."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/profiles/${id}/endpoints`} className="pg-btn-secondary text-sm py-2">
              Endpoints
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
        <h2 className="font-display text-lg font-semibold text-ink">Models (endpoint-scoped)</h2>
        <p className="text-xs text-ink-muted leading-relaxed">
          Choose LiteLLM models for <span className="font-mono text-aegean/90">{endpointKey}</span> only. Other endpoints keep
          their own model selections.
        </p>
        <label className="block text-sm font-medium text-ink-muted">
          Endpoint
          <select
            value={endpointKey}
            onChange={(e) => setEndpointKey(e.target.value as ProfileValidateRouteKey)}
            className="pg-select mt-1.5 font-mono text-xs"
          >
            {PROFILE_VALIDATE_ROUTE_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        {(["main_model_id", "judge_model_id", "llm_guard_model_id"] as const).map((key) => (
          <label key={key} className="block text-sm font-medium text-ink-muted">
            {key}
            <select
              value={endpointModels[key] ?? ""}
              onChange={(e) => setEndpointModelKey(key, e.target.value)}
              className="pg-select mt-1.5 font-mono text-xs"
            >
              <option value="">—</option>
              {modelOptions.map((mid) => (
                <option key={mid} value={mid}>
                  {mid}
                </option>
              ))}
            </select>
          </label>
        ))}
        <div className="rounded-xl border border-line bg-surface-0/80 px-4 py-3 text-sm text-ink-muted space-y-1">
          <p>
            Status: <span className="text-ink font-medium">{profile?.status}</span>
          </p>
          <p>
            Version: <span className="font-mono text-aegean/90">{profile?.version}</span>
          </p>
        </div>
      </section>

      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-line/90 bg-surface-0/95 px-4 py-3 backdrop-blur-md md:static md:z-0 md:border-0 md:bg-transparent md:backdrop-blur-none md:px-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleSaveDraft()} className="pg-btn-secondary text-sm">
              Save draft
            </button>
            <button type="button" onClick={() => void handlePublish()} className="pg-btn-primary text-sm">
              Publish
            </button>
          </div>
          <p className="text-xs text-ink-muted hidden sm:block max-w-md">
            Publishing saves your profile, bumps the version, and exposes validation routes with a bearer token.
          </p>
        </div>
      </div>
    </div>
  )
}
