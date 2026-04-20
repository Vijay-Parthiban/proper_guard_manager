import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, Navigate, useBlocker, useParams } from "react-router-dom"
import { apiGet, apiPut } from "../api/client"
import { GuardrailsValidatorsPanel } from "../components/GuardrailsValidatorsPanel"
import { LlmGuardConfigPanel, LlmGuardScannerListPane } from "../components/LlmGuardConfigPanel"
import { PageHeader } from "../components/PageHeader"
import { isProfileValidateRouteKey } from "../constants/validate-routes"
import { cloneEndpointFrameworkConfig, cloneEndpointFrameworkSelection } from "../lib/endpoint-framework-clone"
import { syncFrameworkStackFlags } from "../lib/framework-stack-sync"
import { createEmptyProfileConfig, mergeLoadedProfileConfig } from "../lib/profile-config-defaults"
import type {
  EndpointFrameworkConfig,
  EndpointFrameworkSelection,
  LiteLLMModel,
  ModelSelection,
  ProfileConfig,
  ProfileRead,
} from "../types"

const ROUTE_META: Record<
  string,
  { title: string; path: string; showOutputRow: boolean }
> = {
  input: { title: "Validate input", path: "POST /validate/input", showOutputRow: false },
  retrieval: { title: "Validate retrieval", path: "POST /validate/retrieval", showOutputRow: false },
  document_ingestion: {
    title: "Document ingestion validator",
    path: "POST /validate/document-ingestion",
    showOutputRow: false,
  },
  ingestion_chunk: {
    title: "Ingestion chunk validator",
    path: "POST /validate/ingestion-chunk",
    showOutputRow: false,
  },
  context: { title: "Validate context", path: "POST /validate/context", showOutputRow: false },
  output: { title: "Validate output", path: "POST /validate/output", showOutputRow: true },
  full: { title: "Validate full pipeline", path: "POST /validate/full", showOutputRow: true },
}

const normalizeSelection = (raw: EndpointFrameworkSelection | undefined): EndpointFrameworkSelection => ({
  enabled: raw?.enabled !== false,
  guardrails_input_stages: raw?.guardrails_input_stages,
  guardrails_output_stage: raw?.guardrails_output_stage,
  llm_guard_input_scanners: raw?.llm_guard_input_scanners,
  llm_guard_output_scanners: raw?.llm_guard_output_scanners,
  guardrails_input_validators: raw?.guardrails_input_validators,
  guardrails_output_validators: raw?.guardrails_output_validators,
  llm_guard_input_items: raw?.llm_guard_input_items,
  llm_guard_output_items: raw?.llm_guard_output_items,
  models: raw?.models,
})

const usesInputLayers = (endpoint: string) =>
  ["input", "retrieval", "context", "document_ingestion", "ingestion_chunk", "full"].includes(endpoint)

const usesOutputLayers = (endpoint: string) => ["output", "full"].includes(endpoint)

export const EndpointFrameworkPage = () => {
  const { id, endpointKey } = useParams<{ id: string; endpointKey: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [cfg, setCfg] = useState<ProfileConfig>(createEmptyProfileConfig())
  const [savedCfgJson, setSavedCfgJson] = useState("")
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)
  const [modelCatalog, setModelCatalog] = useState<LiteLLMModel[]>([])

  const dirty = savedCfgJson !== "" && JSON.stringify(cfg) !== savedCfgJson

  const blocker = useBlocker(dirty)

  useEffect(() => {
    if (blocker.state !== "blocked") {
      return
    }
    const ok = window.confirm(
      "You have unsaved changes on this page. Leave without saving? Unsaved edits will be discarded.",
    )
    if (ok) {
      blocker.proceed()
    } else {
      blocker.reset()
    }
  }, [blocker])

  useEffect(() => {
    if (!dirty) {
      return
    }
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => window.removeEventListener("beforeunload", onBeforeUnload)
  }, [dirty])

  useEffect(() => {
    if (!id || !endpointKey || !isProfileValidateRouteKey(endpointKey)) {
      return
    }
    const load = async () => {
      try {
        const p = await apiGet<ProfileRead>(`/profiles/${id}`)
        setProfile(p)
        const merged = mergeLoadedProfileConfig(p.config)
        setCfg(merged)
        setSavedCfgJson(JSON.stringify(merged))
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load profile")
      }
    }
    void load()
  }, [id, endpointKey])

  useEffect(() => {
    const load = async () => {
      try {
        const res = await apiGet<{ data: LiteLLMModel[] }>("/models")
        setModelCatalog(res.data ?? [])
      } catch {
        setModelCatalog([])
      }
    }
    void load()
  }, [])

  const modelOptions = useMemo(() => modelCatalog.map((m) => m.id), [modelCatalog])

  const selection = useMemo(() => {
    if (!endpointKey || !isProfileValidateRouteKey(endpointKey)) {
      return cloneEndpointFrameworkSelection(normalizeSelection(undefined))
    }
    const k = endpointKey as keyof EndpointFrameworkConfig
    return cloneEndpointFrameworkSelection(normalizeSelection(cfg.endpoint_framework?.[k]))
  }, [cfg.endpoint_framework, endpointKey])

  const patchSelection = useCallback(
    (partial: Partial<EndpointFrameworkSelection>) => {
      if (!endpointKey || !isProfileValidateRouteKey(endpointKey)) {
        return
      }
      const k = endpointKey as keyof EndpointFrameworkConfig
      setCfg((c) => {
        const cur = cloneEndpointFrameworkSelection(c.endpoint_framework?.[k])
        const nextSel = cloneEndpointFrameworkSelection({ ...cur, ...partial })
        return syncFrameworkStackFlags({
          ...c,
          endpoint_framework: {
            ...cloneEndpointFrameworkConfig(c.endpoint_framework),
            [k]: nextSel,
          },
        })
      })
    },
    [endpointKey],
  )

  const handleSave = useCallback(async () => {
    if (!id || !profile) {
      return
    }
    setSaving(true)
    setSaveError(null)
    setSavedOk(false)
    try {
      const toSave = syncFrameworkStackFlags(cfg)
      const updated = await apiPut<ProfileRead>(`/profiles/${id}`, {
        name: profile.name,
        description: profile.description ?? "",
        domain_label: profile.domain_label ?? "",
        config: toSave,
      })
      setProfile(updated)
      const merged = mergeLoadedProfileConfig(updated.config)
      setCfg(merged)
      setSavedCfgJson(JSON.stringify(merged))
      setSavedOk(true)
      window.setTimeout(() => setSavedOk(false), 2500)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }, [id, profile, cfg])

  if (!id || !endpointKey) {
    return <p className="text-danger">Missing route</p>
  }

  if (!isProfileValidateRouteKey(endpointKey)) {
    return <Navigate to={`/profiles/${id}/endpoints`} replace />
  }

  const meta = ROUTE_META[endpointKey]

  const grInput = selection.guardrails_input_validators ?? []
  const grOut = selection.guardrails_output_validators ?? []
  const lgIn = selection.llm_guard_input_items ?? []
  const lgOut = selection.llm_guard_output_items ?? []
  const endpointModels: ModelSelection = selection.models ?? {
    main_model_id: null,
    judge_model_id: null,
    llm_guard_model_id: null,
  }

  return (
    <div className="space-y-10 max-w-5xl pb-28 md:pb-8">
      <PageHeader
        eyebrow="Endpoint"
        title={meta.title}
        subtitle="Bindings for this HTTP route only. Validators and scanners configured here are stored on this route and do not affect other endpoints."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/profiles/${id}/endpoints`} className="pg-btn-secondary text-sm py-2">
              Back to dashboard
            </Link>
          </div>
        }
      />

      {loadError ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{loadError}</div>
      ) : null}

      {!profile && !loadError ? (
        <div className="pg-card flex items-center gap-4 px-6 py-8">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
          <p className="text-sm text-ink-muted">Loading profile…</p>
        </div>
      ) : null}

      {profile ? (
        <>
          <section className="space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">This HTTP route</h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              <span className="font-mono text-aegean/90">{meta.path}</span> — edit validators and scanners below. Each list
              belongs only to this endpoint; changing them does not change other routes.
            </p>
          </section>

          <section className="pg-card p-6 space-y-5">
            <h2 className="font-display text-lg font-semibold text-ink">Models (this endpoint)</h2>
            <p className="text-xs text-ink-muted leading-relaxed max-w-2xl">
              These LiteLLM model ids are saved on <span className="font-mono text-aegean/90">{endpointKey}</span> only.
              Updating them won&apos;t affect other endpoints.
            </p>
            {(["main_model_id", "judge_model_id", "llm_guard_model_id"] as const).map((key) => (
              <label key={key} className="block text-sm font-medium text-ink-muted">
                {key}
                <select
                  value={endpointModels[key] ?? ""}
                  onChange={(e) =>
                    patchSelection({
                      models: { ...endpointModels, [key]: e.target.value || null },
                    })
                  }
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
          </section>

          {usesInputLayers(endpointKey) ? (
            <GuardrailsValidatorsPanel
              scope="route"
              validators={grInput}
              onChange={(validators) => patchSelection({ guardrails_input_validators: validators })}
              heading="Guardrails AI — input stage"
              subheading="Runs on user text, chunks, or context for this route (same layer as the pipeline’s input-side checks)."
            />
          ) : null}

          {usesOutputLayers(endpointKey) ? (
            <GuardrailsValidatorsPanel
              scope="route"
              validators={grOut}
              onChange={(validators) => patchSelection({ guardrails_output_validators: validators })}
              heading="Guardrails AI — output stage"
              subheading="Runs on model output for this route."
            />
          ) : null}

          {usesInputLayers(endpointKey) ? (
            <LlmGuardScannerListPane
              stage="input"
              scanners={lgIn}
              onChange={(llm_guard_input_items) => patchSelection({ llm_guard_input_items })}
              title="LLM Guard — input scanners"
              hint="Runs on input-side text for this route (order top → bottom)."
            />
          ) : null}

          {usesOutputLayers(endpointKey) ? (
            <LlmGuardScannerListPane
              stage="output"
              scanners={lgOut}
              onChange={(llm_guard_output_items) => patchSelection({ llm_guard_output_items })}
              title="LLM Guard — output scanners"
              hint="Runs on model output for this route."
            />
          ) : null}

          <section className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-ink">LLM Guard — shared settings</h2>
            <p className="text-sm text-ink-muted leading-relaxed max-w-3xl">
              Run flags and threshold presets apply to the profile. Scanner rows for this HTTP route are configured above.
            </p>
            <LlmGuardConfigPanel
              llmGuard={cfg.llm_guard}
              omitScannerLists
              onChange={(llm_guard) => setCfg((c) => syncFrameworkStackFlags({ ...c, llm_guard }))}
            />
          </section>

          {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}
          {savedOk ? <p className="text-sm text-aegean">Saved.</p> : null}

          <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-line/90 bg-surface-0/95 px-4 py-3 backdrop-blur-md md:static md:z-0 md:border-0 md:bg-transparent md:backdrop-blur-none md:px-0">
            <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="pg-btn-primary text-sm"
                  disabled={saving || !dirty}
                  onClick={() => void handleSave()}
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </div>
              <p className="text-xs text-ink-muted hidden sm:block max-w-md">
                Saves this route&apos;s validators and scanners plus shared LLM Guard settings.
              </p>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
