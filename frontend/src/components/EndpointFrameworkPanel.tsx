import { useEffect, useMemo, useState } from "react"
import { apiGet, apiPut } from "../api/client"
import type {
  EndpointFrameworkConfig,
  EndpointFrameworkSelection,
  ProfileConfig,
  ProfileRead,
} from "../types"

type ListMode = "default" | "none" | "custom"

const listMode = (v: string[] | null | undefined): ListMode => {
  if (v === undefined || v === null) return "default"
  if (v.length === 0) return "none"
  return "custom"
}

type TriSelectProps = {
  label: string
  hint: string
  allNames: string[]
  value: string[] | null | undefined
  onChange: (next: string[] | null | undefined) => void
}

const TriSelect = ({ label, hint, allNames, value, onChange }: TriSelectProps) => {
  const mode = listMode(value)
  const selected = mode === "custom" && Array.isArray(value) ? value : []

  const handleMode = (m: ListMode) => {
    if (m === "default") onChange(undefined)
    else if (m === "none") onChange([])
    else onChange(allNames.length ? [...allNames] : [])
  }

  const toggleName = (name: string) => {
    const set = new Set(selected)
    if (set.has(name)) set.delete(name)
    else set.add(name)
    onChange(Array.from(set))
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-xs font-medium text-ink">{label}</span>
        <span className="text-[11px] text-ink-muted">{hint}</span>
      </div>
      <div className="flex flex-wrap gap-2">
        {(["default", "none", "custom"] as const).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => handleMode(m)}
            className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
              mode === m ? "border-brand bg-brand/15 text-ink" : "border-line text-ink-muted hover:border-line-bright"
            }`}
          >
            {m === "default" ? "All (default)" : m === "none" ? "None" : "Custom"}
          </button>
        ))}
      </div>
      {mode === "custom" && allNames.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {allNames.map((name) => (
            <label
              key={name}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2 py-1 text-xs ${
                selected.includes(name) ? "border-aegean/60 bg-aegean/10 text-ink" : "border-line text-ink-muted"
              }`}
            >
              <input
                type="checkbox"
                checked={selected.includes(name)}
                onChange={() => toggleName(name)}
                className="rounded border-line"
              />
              {name}
            </label>
          ))}
        </div>
      ) : null}
      {mode === "custom" && allNames.length === 0 ? (
        <p className="text-[11px] text-warn">No options — enable items in the profile first.</p>
      ) : null}
    </div>
  )
}

export type EndpointRouteFrameworkSectionProps = {
  title: string
  path: string
  selection: EndpointFrameworkSelection
  onChange: (next: EndpointFrameworkSelection) => void
  grInputNames: string[]
  grOutputNames: string[]
  inScannerNames: string[]
  outScannerNames: string[]
  showOutputRow: boolean
  /** When true, renders as an open card (for single-route editor page). */
  layout?: "accordion" | "page"
}

export const EndpointRouteFrameworkFields = ({
  title,
  path,
  selection,
  onChange,
  grInputNames,
  grOutputNames,
  inScannerNames,
  outScannerNames,
  showOutputRow,
  layout = "accordion",
}: EndpointRouteFrameworkSectionProps) => {
  const inner = (
    <>
      {layout === "page" ? (
        <div className="border-b border-line/80 px-5 py-4">
          <p className="text-aegean/90 font-mono text-xs">{path}</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">{title}</h2>
        </div>
      ) : null}
      <div className={`space-y-4 ${layout === "page" ? "px-5 pb-6 pt-4" : "border-t border-line/80 px-4 pb-4 pt-3"}`}>
      <TriSelect
        label="Guardrails AI — input-stage validators"
        hint="BanList, Toxic… on user/chunk/context text. Default = all enabled in profile."
        allNames={grInputNames}
        value={selection.guardrails_input_stages}
        onChange={(v) => onChange({ ...selection, guardrails_input_stages: v })}
      />
      {showOutputRow ? (
        <TriSelect
          label="Guardrails AI — output-stage validators"
          hint="Applied to model reply on /validate/output. Default = all enabled."
          allNames={grOutputNames}
          value={selection.guardrails_output_stage}
          onChange={(v) => onChange({ ...selection, guardrails_output_stage: v })}
        />
      ) : null}
      <TriSelect
        label="LLM Guard — input scanners"
        hint="PromptInjection, Toxicity…. Default = all enabled input scanners in profile."
        allNames={inScannerNames}
        value={selection.llm_guard_input_scanners}
        onChange={(v) => onChange({ ...selection, llm_guard_input_scanners: v })}
      />
      {showOutputRow ? (
        <TriSelect
          label="LLM Guard — output scanners"
          hint="Default = all enabled output scanners in profile."
          allNames={outScannerNames}
          value={selection.llm_guard_output_scanners}
          onChange={(v) => onChange({ ...selection, llm_guard_output_scanners: v })}
        />
      ) : null}
      </div>
    </>
  )

  if (layout === "page") {
    return <section className="pg-card overflow-hidden">{inner}</section>
  }

  return (
    <details className="pg-card group open:border-brand/30">
      <summary className="cursor-pointer list-none px-4 py-3 font-display text-sm font-semibold text-ink marker:content-none [&::-webkit-details-marker]:hidden">
        <span className="text-aegean/90 font-mono text-xs">{path}</span>
        <span className="ml-2">{title}</span>
      </summary>
      {inner}
    </details>
  )
}

const emptySel = (): EndpointFrameworkSelection => ({})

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
        setProfile(p)
        setFw(p.config.endpoint_framework ?? {})
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load profile")
      }
    }
    void run()
  }, [profileId])

  const grInputNames = useMemo(() => {
    const v = profile?.config.guardrails_ai.validators.filter((x) => x.enabled).map((x) => x.name) ?? []
    return v
  }, [profile])

  const grOutputNames = useMemo(() => grInputNames, [grInputNames])

  const inScannerNames = useMemo(
    () => profile?.config.llm_guard.input_scanners.filter((s) => s.enabled).map((s) => s.name) ?? [],
    [profile],
  )
  const outScannerNames = useMemo(
    () => profile?.config.llm_guard.output_scanners.filter((s) => s.enabled).map((s) => s.name) ?? [],
    [profile],
  )

  const handleSave = async () => {
    if (!profile) return
    setSaving(true)
    setSaveError(null)
    setSavedOk(false)
    try {
      const nextConfig: ProfileConfig = {
        ...profile.config,
        endpoint_framework: fw,
      }
      const updated = await apiPut<ProfileRead>(`/profiles/${profileId}`, {
        name: profile.name,
        description: profile.description ?? "",
        domain_label: profile.domain_label ?? "",
        config: nextConfig,
      })
      setProfile(updated)
      setFw(updated.config.endpoint_framework ?? {})
      setSavedOk(true)
      window.setTimeout(() => setSavedOk(false), 2500)
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed")
    } finally {
      setSaving(false)
    }
  }

  const setKey = (key: keyof EndpointFrameworkConfig, sel: EndpointFrameworkSelection) => {
    setFw((prev) => ({ ...prev, [key]: sel }))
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
          Choose which Guardrails AI validators and LLM Guard scanners apply to each HTTP route.{" "}
          <strong className="text-ink">All (default)</strong> uses every enabled item from your profile.{" "}
          <strong className="text-ink">None</strong> skips that layer on that route. Context route defaults to DetectPII-only
          for Guardrails when left as default — set <strong className="text-ink">Custom</strong> to override.
        </p>
      </div>

      <div className="space-y-3">
        <EndpointRouteFrameworkFields
          title="Validate input"
          path="POST /validate/input"
          selection={fw.input ?? emptySel()}
          onChange={(s) => setKey("input", s)}
          grInputNames={grInputNames}
          grOutputNames={grOutputNames}
          inScannerNames={inScannerNames}
          outScannerNames={outScannerNames}
          showOutputRow={false}
        />
        <EndpointRouteFrameworkFields
          title="Validate retrieval"
          path="POST /validate/retrieval"
          selection={fw.retrieval ?? emptySel()}
          onChange={(s) => setKey("retrieval", s)}
          grInputNames={grInputNames}
          grOutputNames={grOutputNames}
          inScannerNames={inScannerNames}
          outScannerNames={outScannerNames}
          showOutputRow={false}
        />
        <EndpointRouteFrameworkFields
          title="Validate context"
          path="POST /validate/context"
          selection={fw.context ?? emptySel()}
          onChange={(s) => setKey("context", s)}
          grInputNames={grInputNames}
          grOutputNames={grOutputNames}
          inScannerNames={inScannerNames}
          outScannerNames={outScannerNames}
          showOutputRow={false}
        />
        <EndpointRouteFrameworkFields
          title="Validate output"
          path="POST /validate/output"
          selection={fw.output ?? emptySel()}
          onChange={(s) => setKey("output", s)}
          grInputNames={grInputNames}
          grOutputNames={grOutputNames}
          inScannerNames={inScannerNames}
          outScannerNames={outScannerNames}
          showOutputRow
        />
        <EndpointRouteFrameworkFields
          title="Validate full pipeline"
          path="POST /validate/full"
          selection={fw.full ?? emptySel()}
          onChange={(s) => setKey("full", s)}
          grInputNames={grInputNames}
          grOutputNames={grOutputNames}
          inScannerNames={inScannerNames}
          outScannerNames={outScannerNames}
          showOutputRow
        />
      </div>

      {saveError ? <p className="text-sm text-danger">{saveError}</p> : null}
      {savedOk ? <p className="text-sm text-aegean">Saved endpoint bindings.</p> : null}

      <div className="flex flex-wrap gap-2">
        <button type="button" className="pg-btn-primary text-sm" disabled={saving} onClick={() => void handleSave()}>
          {saving ? "Saving…" : "Save endpoint bindings"}
        </button>
      </div>
    </section>
  )
}
