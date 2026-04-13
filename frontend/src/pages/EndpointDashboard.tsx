import { useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiBaseUrl, apiGet } from "../api/client"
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
    return <p className="text-red-400">Missing id</p>
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex justify-between gap-4 flex-wrap items-center">
        <h1 className="text-2xl font-semibold">Endpoint dashboard</h1>
        <div className="flex flex-wrap gap-3 items-center">
          <Link
            to={`/profiles/${id}/test`}
            className="inline-flex items-center rounded-lg bg-emerald-600 hover:bg-emerald-500 px-4 py-2 text-sm font-medium text-white focus:outline-none focus:ring-2 focus:ring-emerald-400"
          >
            Test endpoints
          </Link>
          <Link to={`/profiles/${id}/edit`} className="text-emerald-400 text-sm hover:underline">
            Edit profile
          </Link>
        </div>
      </div>
      {error && <p className="text-red-400">{error}</p>}
      {!profile && !error && <p className="text-slate-500">Loading…</p>}
      {profile && profile.status !== "published" && (
        <p className="text-amber-300 text-sm">Publish the profile to receive an endpoint token.</p>
      )}
      {profile && endpointDocs && (
        <div className="space-y-6">
          <div className="rounded-lg border border-slate-800 p-4 bg-slate-900/40 space-y-2">
            <div className="text-sm font-medium text-slate-200">Authentication</div>
            <p className="text-sm text-slate-400">
              Every validation request below must include header{' '}
              <code className="text-emerald-300/90 text-xs">Authorization: Bearer &lt;token&gt;</code> using the token
              shown here. The profile must be <span className="text-slate-300">published</span>; otherwise the API returns
              403.
            </p>
            <div className="text-sm text-slate-400 pt-1">Bearer token (endpoint secret)</div>
            <code className="text-xs break-all text-emerald-300 block">{profile.endpoint_token}</code>
          </div>

          <p className="text-sm text-slate-400">
            Base URL for this environment:{" "}
            <code className="text-slate-200 text-xs">{apiBaseUrl.replace(/\/$/, "")}</code>. All paths below are under{" "}
            <code className="text-slate-200 text-xs">/validate/…</code>. Responses are JSON (see OpenAPI at{" "}
            <code className="text-slate-200 text-xs">/docs</code> on the API server).
          </p>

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

          <Link
            to={`/profiles/${id}/eval`}
            className="inline-block text-sm text-emerald-400 hover:underline"
          >
            Open evaluation runner
          </Link>
        </div>
      )}
    </div>
  )
}
