import { useEffect, useState } from "react"
import { Link } from "react-router-dom"
import { apiGet, apiPut } from "../api/client"
import { PROFILE_VALIDATE_ROUTE_KEYS } from "../constants/validate-routes"
import { cloneEndpointFrameworkConfig } from "../lib/endpoint-framework-clone"
import { mergeLoadedProfileConfig } from "../lib/profile-config-defaults"
import { syncFrameworkStackFlags } from "../lib/framework-stack-sync"
import type { EndpointFrameworkConfig, EndpointFrameworkSelection, ProfileConfig, ProfileRead } from "../types"

const ROUTE_META: Record<
  (typeof PROFILE_VALIDATE_ROUTE_KEYS)[number],
  { title: string; path: string }
> = {
  input: { title: "Validate input", path: "POST /validate/input" },
  retrieval: { title: "Validate retrieval", path: "POST /validate/retrieval" },
  context: { title: "Validate context", path: "POST /validate/context" },
  output: { title: "Validate output", path: "POST /validate/output" },
  full: { title: "Validate full pipeline", path: "POST /validate/full" },
  document_ingestion: { title: "Document ingestion validator", path: "POST /validate/document-ingestion" },
  ingestion_chunk: { title: "Ingestion chunk validator", path: "POST /validate/ingestion-chunk" },
}

const summarizeRoute = (sel: EndpointFrameworkSelection | undefined) => {
  const s = sel ?? {}
  return {
    grIn: s.guardrails_input_validators?.length ?? 0,
    grOut: s.guardrails_output_validators?.length ?? 0,
    lgIn: s.llm_guard_input_items?.length ?? 0,
    lgOut: s.llm_guard_output_items?.length ?? 0,
  }
}

export const EndpointFrameworkPanel = ({ profileId }: { profileId: string }) => {
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [fw, setFw] = useState<EndpointFrameworkConfig>({})
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)

  useEffect(() => {
    const run = async () => {
      try {
        const p = await apiGet<ProfileRead>(`/profiles/${profileId}`)
        const merged = mergeLoadedProfileConfig(p.config)
        setProfile({ ...p, config: merged })
        setFw(cloneEndpointFrameworkConfig(merged.endpoint_framework))
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load profile")
      }
    }
    void run()
  }, [profileId])

  const handleSave = async () => {
    if (!profile) {
      return
    }
    setSaving(true)
    setSaveError(null)
    setSavedOk(false)
    try {
      const nextConfig: ProfileConfig = syncFrameworkStackFlags({
        ...profile.config,
        endpoint_framework: cloneEndpointFrameworkConfig(fw),
      })
      const updated = await apiPut<ProfileRead>(`/profiles/${profileId}`, {
        name: profile.name,
        description: profile.description ?? "",
        domain_label: profile.domain_label ?? "",
        config: nextConfig,
      })
      const merged = mergeLoadedProfileConfig(updated.config)
      setProfile({ ...updated, config: merged })
      setFw(cloneEndpointFrameworkConfig(merged.endpoint_framework))
      setSavedOk(true)
      window.setTimeout(() => setSavedOk(false), 2500)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  if (loadError) {
    return <p className="text-sm text-danger">{loadError}</p>
  }
  if (!profile) {
    return (
      <div className="pg-card flex items-center gap-3 px-5 py-6">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
        <span className="text-sm text-ink-muted">Loading…</span>
      </div>
    )
  }

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-display text-lg font-semibold text-ink">Per-endpoint frameworks</h2>
        <p className="mt-1 text-sm text-ink-muted leading-relaxed">
          Each HTTP route has its own Guardrails and LLM Guard rows. Open <strong className="text-ink">Configure</strong> to
          edit one endpoint without affecting others.
        </p>
      </div>

      <div className="space-y-2">
        {PROFILE_VALIDATE_ROUTE_KEYS.map((slug) => {
          const sel = fw[slug]
          const { grIn, grOut, lgIn, lgOut } = summarizeRoute(sel)
          const meta = ROUTE_META[slug]
          return (
            <div
              key={slug}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line/80 bg-surface-0/40 px-4 py-3"
            >
              <div>
                <p className="font-mono text-[11px] text-aegean/90">{meta.path}</p>
                <p className="text-sm font-semibold text-ink">{meta.title}</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  In GR {grIn} · out GR {grOut} · in LG {lgIn} · out LG {lgOut}
                </p>
              </div>
              <Link to={`/profiles/${profileId}/endpoints/${slug}`} className="pg-btn-secondary text-xs py-2">
                Configure
              </Link>
            </div>
          )
        })}
      </div>

      {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}
      {savedOk ? <p className="text-sm text-aegean">Saved endpoint configuration.</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="pg-btn-primary text-sm" disabled={saving} onClick={() => void handleSave()}>
          {saving ? "Saving…" : "Save endpoint configuration"}
        </button>
      </div>
    </section>
  )
}
