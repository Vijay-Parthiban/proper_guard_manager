import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiBaseUrl, apiGet } from "../api/client"
import { PageHeader } from "../components/PageHeader"
import { ValidateEndpointCard } from "../components/ValidateEndpointCard"
import type { ProfileRead } from "../types"

const escapeJsonForCurlDoubleQuotes = (json: string) => json.replace(/\\/g, "\\\\").replace(/"/g, '\\"')

const buildValidateCurl = (base: string, validatePath: string, token: string, body: Record<string, unknown>) => {
  const url = `${base}${validatePath}`
  const escaped = escapeJsonForCurlDoubleQuotes(JSON.stringify(body))
  return `curl -X POST ${url} -H "Authorization: Bearer ${token}" -H "Content-Type: application/json" -d "${escaped}"`
}

export const EndpointDashboard = () => {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    const run = async () => {
      try {
        const p = await apiGet<ProfileRead>(`/profiles/${id}`)
        setProfile(p)
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed")
      }
    }
    void run()
  }, [id])

  const endpointDocs = useMemo(() => {
    if (!profile?.endpoint_token) {
      return null
    }
    const base = apiBaseUrl.replace(/\/$/, "")
    const tok = profile.endpoint_token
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

  if (!id) {
    return <p className="text-danger">Missing id</p>
  }

  return (
    <div className="space-y-8 max-w-4xl">
      <PageHeader
        eyebrow="Integration"
        title="Endpoint dashboard"
        subtitle="Bearer-authenticated validation routes for this profile. Copy curl snippets or wire your own client."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/profiles/${id}/test`} className="pg-btn-primary text-sm py-2">
              Test endpoints
            </Link>
            <Link to={`/profiles/${id}/edit`} className="pg-btn-secondary text-sm py-2">
              Edit profile
            </Link>
          </div>
        }
      />

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</div>
      ) : null}
      {!profile && !error ? (
        <div className="pg-card flex items-center gap-4 px-6 py-8">
          <div className="h-9 w-9 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
          <p className="text-sm text-ink-muted">Loading profile…</p>
        </div>
      ) : null}
      {profile && profile.status !== "published" && (
        <p className="rounded-xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm text-warn">
          Publish the profile to receive an endpoint token.
        </p>
      )}
      {profile && endpointDocs && (
        <div className="space-y-8">
          <div className="pg-card p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-ink">Authentication</h2>
            <p className="text-sm text-ink-muted leading-relaxed">
              Every validation request must include header{" "}
              <code className="rounded bg-surface-0 px-1.5 py-0.5 font-mono text-xs text-aegean">
                Authorization: Bearer &lt;token&gt;
              </code>{" "}
              using the token below. The profile must be <span className="text-ink font-medium">published</span>;
              otherwise the API returns 403.
            </p>
            <p className="text-xs font-mono uppercase tracking-wider text-ink-muted">Bearer token</p>
            <code className="block break-all rounded-lg border border-line bg-surface-0 px-3 py-2 font-mono text-xs text-aegean">
              {profile.endpoint_token}
            </code>
          </div>

          <p className="text-sm text-ink-muted leading-relaxed">
            Base URL:{" "}
            <code className="font-mono text-xs text-ink">{apiBaseUrl.replace(/\/$/, "")}</code>. Paths are under{" "}
            <code className="font-mono text-xs text-aegean">/validate/…</code>. See{" "}
            <code className="font-mono text-xs">/docs</code> on the API server for OpenAPI.
          </p>

          <div className="pg-stagger space-y-6">
            {endpointDocs.map((doc) => (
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

          <Link to={`/profiles/${id}/eval`} className="inline-flex pg-btn-ghost text-sm">
            Open evaluation runner →
          </Link>
        </div>
      )}
    </div>
  )
}
