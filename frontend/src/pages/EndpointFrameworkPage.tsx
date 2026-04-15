import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, Navigate, useBlocker, useParams } from "react-router-dom"
import { apiGet, apiPut } from "../api/client"
import { EndpointRouteFrameworkFields } from "../components/EndpointFrameworkPanel"
import { GuardrailsValidatorsPanel } from "../components/GuardrailsValidatorsPanel"
import { LlmGuardConfigPanel } from "../components/LlmGuardConfigPanel"
import { PageHeader } from "../components/PageHeader"
import { isProfileValidateRouteKey } from "../constants/validate-routes"
import { syncFrameworkStackFlags } from "../lib/framework-stack-sync"
import { createEmptyProfileConfig, mergeLoadedProfileConfig } from "../lib/profile-config-defaults"
import type {
  EndpointFrameworkConfig,
  EndpointFrameworkSelection,
  ProfileConfig,
  ProfileRead,
} from "../types"

const ROUTE_META: Record<
  string,
  { title: string; path: string; showOutputRow: boolean }
> = {
  input: { title: "Validate input", path: "POST /validate/input", showOutputRow: false },
  retrieval: { title: "Validate retrieval", path: "POST /validate/retrieval", showOutputRow: false },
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
})

export const EndpointFrameworkPage = () => {
  const { id, endpointKey } = useParams<{ id: string; endpointKey: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [cfg, setCfg] = useState<ProfileConfig>(createEmptyProfileConfig())
  const [savedCfgJson, setSavedCfgJson] = useState("")
  const [loadError, setLoadError] = useState<string | null>(null)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedOk, setSavedOk] = useState(false)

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

  const selection = useMemo(() => {
    if (!endpointKey || !isProfileValidateRouteKey(endpointKey)) {
      return normalizeSelection(undefined)
    }
    const k = endpointKey as keyof EndpointFrameworkConfig
    return normalizeSelection(cfg.endpoint_framework?.[k])
  }, [cfg.endpoint_framework, endpointKey])

  const setSelectionForRoute = useCallback(
    (next: EndpointFrameworkSelection) => {
      if (!endpointKey || !isProfileValidateRouteKey(endpointKey)) {
        return
      }
      const k = endpointKey as keyof EndpointFrameworkConfig
      setCfg((c) =>
        syncFrameworkStackFlags({
          ...c,
          endpoint_framework: {
            ...c.endpoint_framework,
            [k]: next,
          },
        }),
      )
    },
    [endpointKey],
  )

  const grInputNames = useMemo(
    () => cfg.guardrails_ai.validators.filter((x) => x.enabled).map((x) => x.name),
    [cfg.guardrails_ai.validators],
  )
  const grOutputNames = useMemo(() => grInputNames, [grInputNames])
  const inScannerNames = useMemo(
    () => cfg.llm_guard.input_scanners.filter((s) => s.enabled).map((s) => s.name),
    [cfg.llm_guard.input_scanners],
  )
  const outScannerNames = useMemo(
    () => cfg.llm_guard.output_scanners.filter((s) => s.enabled).map((s) => s.name),
    [cfg.llm_guard.output_scanners],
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

  return (
    <div className="space-y-10 max-w-5xl pb-28 md:pb-8">
      <PageHeader
        eyebrow="Endpoint"
        title={meta.title}
        subtitle="Configure this HTTP route: which validators and scanners apply here, plus the shared Guardrails AI and LLM Guard libraries for this profile. Stack runtimes turn on automatically when you enable at least one validator or scanner."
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
              Bindings for <span className="font-mono text-aegean/90">{meta.path}</span> only.{" "}
              <strong className="text-ink">All (default)</strong> uses every <span className="font-medium">enabled</span>{" "}
              validator or scanner from the libraries below for that layer. <strong className="text-ink">None</strong> skips
              that layer. Context route: Guardrails default is DetectPII-only unless you choose Custom.
            </p>
            <EndpointRouteFrameworkFields
              layout="page"
              title={meta.title}
              path={meta.path}
              selection={selection}
              onChange={setSelectionForRoute}
              grInputNames={grInputNames}
              grOutputNames={grOutputNames}
              inScannerNames={inScannerNames}
              outScannerNames={outScannerNames}
              showOutputRow={meta.showOutputRow}
            />
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-ink">Guardrails AI — library</h2>
            <p className="text-sm text-ink-muted leading-relaxed max-w-3xl">
              Add validators from the catalog, reorder them, and configure parameters. Nothing runs until you enable a row
              and the route bindings above include it (or use All default).
            </p>
            <GuardrailsValidatorsPanel
              guardrailsAi={cfg.guardrails_ai}
              onChange={(next) =>
                setCfg((c) => syncFrameworkStackFlags({ ...c, guardrails_ai: next }))
              }
            />
          </section>

          <section className="space-y-4">
            <h2 className="font-display text-lg font-semibold text-ink">LLM Guard — library</h2>
            <p className="text-sm text-ink-muted leading-relaxed max-w-3xl">
              Add input and output scanners the same way. Quick thresholds and pipeline switches apply to configured
              scanners below.
            </p>
            <LlmGuardConfigPanel
              llmGuard={cfg.llm_guard}
              onChange={(llm_guard) =>
                setCfg((c) => syncFrameworkStackFlags({ ...c, llm_guard }))
              }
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
                <Link to={`/profiles/${id}/models`} className="pg-btn-secondary text-sm py-2 inline-flex items-center">
                  Models & publish →
                </Link>
              </div>
              <p className="text-xs text-ink-muted hidden sm:block max-w-md">
                Saves route bindings and both libraries on this profile.
              </p>
            </div>
          </div>
        </>
      ) : null}
    </div>
  )
}
