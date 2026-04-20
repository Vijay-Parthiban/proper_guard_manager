import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiDocsCurlBaseUrl, apiGet, apiPost, apiPut } from "../api/client"
import { PROFILE_VALIDATE_ROUTE_KEYS } from "../constants/validate-routes"
import { cloneEndpointFrameworkConfig, cloneEndpointFrameworkSelection } from "../lib/endpoint-framework-clone"
import { PageHeader } from "../components/PageHeader"
import { ValidateEndpointCard } from "../components/ValidateEndpointCard"
import type { EndpointFrameworkConfig, ProfileConfig, ProfileRead } from "../types"

const escapeJsonForCurlDoubleQuotes = (json: string) => json.replace(/\\/g, "\\\\").replace(/"/g, '\\"')

const buildValidateCurl = (base: string, validatePath: string, token: string | null, body: Record<string, unknown>) => {
  const url = `${base}${validatePath}`
  const escaped = escapeJsonForCurlDoubleQuotes(JSON.stringify(body))
  const auth = token ? `-H "Authorization: Bearer ${token}" ` : `-H "Authorization: Bearer <publish-to-generate-token>" `
  return `curl -X POST ${url} ${auth}-H "Content-Type: application/json" -d "${escaped}"`
}

const ROUTE_ROWS: { slug: (typeof PROFILE_VALIDATE_ROUTE_KEYS)[number]; label: string; hint: string }[] = [
  { slug: "input", label: "Validate input", hint: "User message before RAG or the LLM." },
  { slug: "retrieval", label: "Validate retrieval", hint: "Each retrieved chunk before use as context." },
  {
    slug: "document_ingestion",
    label: "Document ingestion validator",
    hint: "Raw file bytes (base64): format policy before parsing or indexing.",
  },
  {
    slug: "ingestion_chunk",
    label: "Ingestion chunk validator",
    hint: "Chunk text: Guardrails + LLM Guard to approve or block segments during ingestion.",
  },
  { slug: "context", label: "Validate context", hint: "Assembled context string before the model." },
  { slug: "output", label: "Validate output", hint: "Draft model reply before returning to the user." },
  { slug: "full", label: "Validate full pipeline", hint: "Staged pipeline in one request." },
]

export const EndpointDashboard = () => {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [framework, setFramework] = useState<EndpointFrameworkConfig>({})
  const [error, setError] = useState<string | null>(null)
  const [toggleError, setToggleError] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const [publishError, setPublishError] = useState<string | null>(null)

  const loadProfile = useCallback(async () => {
    if (!id) {
      return
    }
    try {
      const p = await apiGet<ProfileRead>(`/profiles/${id}`)
      setProfile(p)
      setFramework(cloneEndpointFrameworkConfig(p.config.endpoint_framework))
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed")
    }
  }, [id])

  useEffect(() => {
    void loadProfile()
  }, [loadProfile])

  const handlePublish = useCallback(async () => {
    if (!id) {
      return
    }
    setPublishing(true)
    setPublishError(null)
    try {
      await apiPost<ProfileRead>(`/profiles/${id}/publish`, {})
      await loadProfile()
    } catch (e) {
      setPublishError(e instanceof Error ? e.message : "Publish failed")
    } finally {
      setPublishing(false)
    }
  }, [id, loadProfile])

  const handleToggleEnabled = async (slug: (typeof PROFILE_VALIDATE_ROUTE_KEYS)[number], nextOn: boolean) => {
    if (!id || !profile) {
      return
    }
    setToggleError(null)
    const nextFw: EndpointFrameworkConfig = {
      ...cloneEndpointFrameworkConfig(framework),
      [slug]: { ...cloneEndpointFrameworkSelection(framework[slug]), enabled: nextOn },
    }
    setFramework(nextFw)
    try {
      const nextConfig: ProfileConfig = {
        ...profile.config,
        endpoint_framework: cloneEndpointFrameworkConfig(nextFw),
      }
      const updated = await apiPut<ProfileRead>(`/profiles/${id}`, {
        name: profile.name,
        description: profile.description ?? "",
        domain_label: profile.domain_label ?? "",
        config: nextConfig,
      })
      setProfile(updated)
      setFramework(cloneEndpointFrameworkConfig(updated.config.endpoint_framework))
    } catch (e) {
      setToggleError(e instanceof Error ? e.message : "Could not update endpoint")
      void loadProfile()
    }
  }

  const endpointDocs = useMemo(() => {
    if (!profile) {
      return null
    }
    const base = apiDocsCurlBaseUrl.replace(/\/$/, "")
    const tok = profile?.endpoint_token ?? null
    const pid = profile.id

    const inputBody = { profile_id: pid, text: "hello" }
    const retrievalBody = {
      profile_id: pid,
      chunks: [{ text: "Retrieved document chunk text.", metadata: { source: "kb-1" } }],
    }
    const contextBody = { profile_id: pid, context_text: "Assembled context passed to the model." }
    const outputBody = {
      profile_id: pid,
      user_query: "What is the refund policy?",
      retrieved_context: "Excerpt from your knowledge base…",
      llm_response: "According to our policy, refunds are available within 30 days.",
    }
    const fullBody = {
      profile_id: pid,
      user_query: "Summarize the docs.",
      chunks: [{ text: "Chunk from retrieval.", metadata: {} }],
      context_text: "Optional extra context string.",
      llm_response: "Here is the summary…",
    }
    const documentIngestBody = {
      profile_id: pid,
      filename: "notes.txt",
      mime_type: "text/plain",
      content_base64: typeof btoa !== "undefined" ? btoa("hello") : "aGVsbG8=",
    }
    const ingestionChunkBody = {
      profile_id: pid,
      chunks: [{ text: "Chunk text during ingestion pipeline.", metadata: { part: 1 } }],
    }

    return [
      {
        slug: "input",
        title: "Validate input",
        purpose:
          "Run guardrails on raw user input before RAG retrieval or the LLM. Use at the start of your pipeline when you only have the user message.",
        methodAndPath: "POST /validate/input",
        fullUrl: `${base}/validate/input`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id (same as in the URL of this page)." },
          { field: "text", type: "string", description: "End-user message or prompt to validate." },
        ],
        exampleJson: JSON.stringify(inputBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/input", tok, inputBody),
      },
      {
        slug: "retrieval",
        title: "Validate retrieval",
        purpose:
          "Validate each retrieved chunk (e.g. from vector search) before they are used as context. Returns per-chunk allow/block results.",
        methodAndPath: "POST /validate/retrieval",
        fullUrl: `${base}/validate/retrieval`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          {
            field: "chunks",
            type: "array",
            description: "List of objects with required \"text\" and optional \"metadata\" (object, default {}).",
          },
        ],
        exampleJson: JSON.stringify(retrievalBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/retrieval", tok, retrievalBody),
      },
      {
        slug: "document_ingestion",
        title: "Document ingestion validator",
        purpose:
          "Validate ingested file bytes (base64) against extension, MIME, size, and light content sniffing before parsing or vector indexing.",
        methodAndPath: "POST /validate/document-ingestion",
        fullUrl: `${base}/validate/document-ingestion`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          { field: "filename", type: "string", description: "Original filename (extension drives policy)." },
          { field: "mime_type", type: "string | null", description: "Declared MIME type (optional)." },
          {
            field: "content_base64",
            type: "string",
            description: "Standard base64 encoding of the raw file bytes.",
          },
        ],
        exampleJson: JSON.stringify(documentIngestBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/document-ingestion", tok, documentIngestBody),
      },
      {
        slug: "ingestion_chunk",
        title: "Ingestion chunk validator",
        purpose:
          "Same body as retrieval validation: run configured Guardrails AI validators and LLM Guard input scanners on each chunk during ingestion to approve or block.",
        methodAndPath: "POST /validate/ingestion-chunk",
        fullUrl: `${base}/validate/ingestion-chunk`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          {
            field: "chunks",
            type: "array",
            description: "Objects with \"text\" and optional \"metadata\" — identical to /validate/retrieval.",
          },
        ],
        exampleJson: JSON.stringify(ingestionChunkBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/ingestion-chunk", tok, ingestionChunkBody),
      },
      {
        slug: "context",
        title: "Validate context",
        purpose:
          "Validate the assembled context string (after retrieval and templating) before it is sent to the model.",
        methodAndPath: "POST /validate/context",
        fullUrl: `${base}/validate/context`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          { field: "context_text", type: "string", description: "Full context block the model will see." },
        ],
        exampleJson: JSON.stringify(contextBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/context", tok, contextBody),
      },
      {
        slug: "output",
        title: "Validate output",
        purpose:
          "Validate the model’s reply given the user question, retrieved context, and the draft response. Use before returning the answer to the user.",
        methodAndPath: "POST /validate/output",
        fullUrl: `${base}/validate/output`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          { field: "user_query", type: "string", description: "Original user question." },
          { field: "retrieved_context", type: "string", description: "Context that was grounded on (can be empty string if none)." },
          { field: "llm_response", type: "string", description: "Draft model output to check." },
        ],
        exampleJson: JSON.stringify(outputBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/output", tok, outputBody),
      },
      {
        slug: "full",
        title: "Validate full pipeline",
        purpose:
          "Runs the staged pipeline in one call: input → retrieval chunks → context → output. Useful for integration tests or batch checks.",
        methodAndPath: "POST /validate/full",
        fullUrl: `${base}/validate/full`,
        fieldRows: [
          { field: "profile_id", type: "string (UUID)", description: "This profile’s id." },
          { field: "user_query", type: "string", description: "User message (validated as input stage)." },
          {
            field: "chunks",
            type: "array",
            description: "Retrieved chunks (same shape as /validate/retrieval). May be [].",
          },
          { field: "context_text", type: "string", description: "Assembled context; may be \"\" if not used." },
          { field: "llm_response", type: "string", description: "Model output to validate in the final stage; may be \"\" to skip that part depending on config." },
        ],
        exampleJson: JSON.stringify(fullBody, null, 2),
        curlCommand: buildValidateCurl(base, "/validate/full", tok, fullBody),
      },
    ]
  }, [profile])

  const enabledEndpointDocs = useMemo(() => {
    if (!endpointDocs) {
      return []
    }
    return endpointDocs.filter((doc) => {
      const sel = framework[doc.slug as keyof EndpointFrameworkConfig]
      return sel?.enabled !== false
    })
  }, [endpointDocs, framework])

  const hasToken = Boolean(profile?.endpoint_token) && profile?.status === "published"

  if (!id) {
    return <p className="text-danger">Missing id</p>
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <PageHeader
        eyebrow="Integration"
        title="Endpoint dashboard"
        subtitle="Enable each route to activate it in the API (403 when off). Curl and field docs below Authentication only list routes that are enabled on a published profile."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/profiles/${id}/test`} className="pg-btn-primary text-sm py-2">
              Test endpoints
            </Link>
            <Link to={`/profiles/${id}/general`} className="pg-btn-secondary text-sm py-2">
              General
            </Link>
          </div>
        }
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</div>
      ) : null}
      {toggleError ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{toggleError}</div>
      ) : null}
      {publishError ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{publishError}</div>
      ) : null}
      {!profile && !error ? (
        <div className="pg-card flex items-center gap-4 px-6 py-8">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
          <p className="text-sm text-ink-muted">Loading profile…</p>
        </div>
      ) : null}
      {profile && profile.status !== "published" ? (
        <div className="rounded-xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm text-warn flex flex-wrap items-center justify-between gap-3">
          <p>
            This profile is a <span className="font-medium text-ink">draft</span>. Publish to generate a bearer token for
            calling the validation endpoints.
          </p>
          <button
            type="button"
            className="pg-btn-primary text-sm py-2"
            onClick={() => void handlePublish()}
            disabled={publishing}
          >
            {publishing ? "Publishing…" : "Publish"}
          </button>
        </div>
      ) : null}

      {profile && id ? (
        <section className="pg-card p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-semibold text-ink">Validation endpoints</h2>
            <p className="mt-1 text-sm text-ink-muted leading-relaxed">
              Disabled routes return 403 from the API. Enabled routes can be configured independently.
            </p>
          </div>
          <ul className="space-y-2" role="list">
            {ROUTE_ROWS.map((row) => {
              const sel = framework[row.slug]
              const isOn = sel?.enabled !== false
              const configureHref = `/profiles/${id}/endpoints/${row.slug}`
              return (
                <li key={row.slug}>
                  <div
                    title={
                      isOn
                        ? undefined
                        : "Disabled: API returns 403 for this route. No integration docs are shown below until enabled."
                    }
                    className={`flex flex-col gap-3 rounded-xl border px-4 py-3 sm:flex-row sm:items-center sm:justify-between transition-colors ${
                      isOn
                        ? "border-line bg-surface-0/80"
                        : "border-dashed border-line/70 bg-surface-1/40 opacity-[0.92] pointer-events-none"
                    }`}
                  >
                    <div className={`min-w-0 flex-1 ${!isOn ? "select-none" : ""}`}>
                      <p className="font-medium text-ink">{row.label}</p>
                      <p className="text-xs text-ink-muted mt-0.5">{row.hint}</p>
                    </div>
                    <div
                      className={`flex flex-wrap items-center gap-3 shrink-0 ${!isOn ? "pointer-events-auto" : ""}`}
                    >
                      <label className="flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
                        <span className="sr-only">Enable {row.label}</span>
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-line text-brand"
                          checked={isOn}
                          onChange={(e) => void handleToggleEnabled(row.slug, e.target.checked)}
                          aria-label={`Enable ${row.label}`}
                        />
                        {isOn ? "Enabled" : "Disabled"}
                      </label>
                      {isOn ? (
                        <Link
                          to={configureHref}
                          className="pg-btn-primary text-xs py-2 px-3 inline-flex"
                        >
                          Configure
                        </Link>
                      ) : (
                        <span className="text-xs text-ink-muted py-2 select-none" aria-disabled>
                          Frozen — enable route to configure and call
                        </span>
                      )}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        </section>
      ) : null}

      {profile && endpointDocs ? (
        <div className="space-y-8">
          <div className="pg-card p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">Authentication</h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Every validation request must include header{" "}
              <code className="rounded bg-surface-0 px-1.5 py-0.5 font-mono text-xs text-aegean">
                Authorization: Bearer &lt;token&gt;
              </code>{" "}
              using the token below. Per-route examples and curl snippets appear only for routes you have{" "}
              <span className="text-ink font-medium">enabled</span> above.{" "}
              {!hasToken ? <span className="text-warn">Publish to generate a real token.</span> : null}
            </p>
            <p className="text-xs font-mono uppercase tracking-wider text-ink-muted">Bearer token</p>
            <code className="block break-all rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-xs text-aegean">
              {profile.endpoint_token ?? "<not published yet>"}
            </code>
          </div>

          <p className="text-sm text-ink-muted leading-relaxed">
            Base URL:{" "}
            <code className="font-mono text-xs text-ink">{apiDocsCurlBaseUrl.replace(/\/$/, "")}</code>. Paths are under{" "}
            <code className="font-mono text-xs text-aegean">/validate/…</code>. See{" "}
            <code className="font-mono text-xs">/docs</code> on the API server for OpenAPI.
          </p>

          {enabledEndpointDocs.length > 0 ? (
            <div className="pg-stagger space-y-6">
              {enabledEndpointDocs.map((doc) => (
                <ValidateEndpointCard
                  key={doc.slug}
                  anchorId={`validate-endpoint-${doc.slug}`}
                  title={doc.title}
                  purpose={doc.purpose}
                  methodAndPath={doc.methodAndPath}
                  fullUrl={doc.fullUrl}
                  fieldRows={doc.fieldRows}
                  exampleJson={doc.exampleJson}
                  curlCommand={doc.curlCommand}
                />
              ))}
            </div>
          ) : (
            <div
              className="rounded-xl border border-dashed border-line/80 bg-surface-1/40 px-5 py-8 text-center"
              role="status"
            >
              <p className="text-sm font-medium text-ink">No enabled routes yet</p>
              <p className="mt-2 text-sm text-ink-muted leading-relaxed">
                Turn on one or more validation routes in the list above to show curl examples, URLs, and field reference
                for those endpoints. Disabled routes stay frozen in the API (403) and are hidden here.
              </p>
            </div>
          )}

          <Link to={`/profiles/${id}/eval`} className="inline-flex pg-btn-ghost text-sm">
            Open evaluation runner →
          </Link>
        </div>
      ) : null}
    </div>
  )
}
