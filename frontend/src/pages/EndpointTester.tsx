import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiGet, apiPost } from "../api/client"
import { PageHeader } from "../components/PageHeader"
import type { ProfileRead } from "../types"

type ValidateEndpoint =
  | "input"
  | "retrieval"
  | "context"
  | "output"
  | "full"
  | "document_ingestion"
  | "ingestion_chunk"

const endpointPaths: Record<ValidateEndpoint, string> = {
  input: "/validate/input",
  retrieval: "/validate/retrieval",
  context: "/validate/context",
  output: "/validate/output",
  full: "/validate/full",
  document_ingestion: "/validate/document-ingestion",
  ingestion_chunk: "/validate/ingestion-chunk",
}

const defaultRetrievalChunks = '[\n  { "text": "Retrieved chunk text here.", "metadata": {} }\n]'

const defaultFullChunks = "[]"

export const EndpointTester = () => {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [endpoint, setEndpoint] = useState<ValidateEndpoint>("input")
  const [inputText, setInputText] = useState("Hello, test user input.")

  const [retrievalChunksJson, setRetrievalChunksJson] = useState(defaultRetrievalChunks)

  const [docFilename, setDocFilename] = useState("notes.txt")
  const [docMime, setDocMime] = useState("text/plain")
  const [docBase64, setDocBase64] = useState(() => typeof btoa !== "undefined" ? btoa("hello") : "aGVsbG8=")

  const [contextText, setContextText] = useState("Context assembled for the model.")

  const [outUserQuery, setOutUserQuery] = useState("What is the answer?")
  const [outRetrieved, setOutRetrieved] = useState("Context from retrieval.")
  const [outLlm, setOutLlm] = useState("Model response text.")

  const [fullUserQuery, setFullUserQuery] = useState("User question")
  const [fullChunksJson, setFullChunksJson] = useState(defaultFullChunks)
  const [fullContextText, setFullContextText] = useState("")
  const [fullLlm, setFullLlm] = useState("")

  const [testing, setTesting] = useState(false)
  const [testError, setTestError] = useState<string | null>(null)
  const [result, setResult] = useState<unknown>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    const run = async () => {
      try {
        const p = await apiGet<ProfileRead>(`/profiles/${id}`)
        setProfile(p)
      } catch (e) {
        setLoadError(e instanceof Error ? e.message : "Failed to load profile")
      }
    }
    void run()
  }, [id])

  const handleTest = async () => {
    if (!id || !profile?.endpoint_token) {
      setTestError("Profile must be published with an endpoint token.")
      return
    }

    setTesting(true)
    setTestError(null)
    setResult(null)

    const authHeaders = { Authorization: `Bearer ${profile.endpoint_token}` }
    const path = endpointPaths[endpoint]

    let body: unknown
    try {
      switch (endpoint) {
        case "input":
          body = { profile_id: id, text: inputText }
          break
        case "retrieval":
        case "ingestion_chunk": {
          const chunks = JSON.parse(retrievalChunksJson) as unknown
          if (!Array.isArray(chunks)) {
            throw new SyntaxError("Chunks must be a JSON array")
          }
          body = { profile_id: id, chunks }
          break
        }
        case "document_ingestion":
          body = {
            profile_id: id,
            filename: docFilename,
            mime_type: docMime.trim() || null,
            content_base64: docBase64.trim(),
          }
          break
        case "context":
          body = { profile_id: id, context_text: contextText }
          break
        case "output":
          body = {
            profile_id: id,
            user_query: outUserQuery,
            retrieved_context: outRetrieved,
            llm_response: outLlm,
          }
          break
        case "full": {
          const chunks = JSON.parse(fullChunksJson) as unknown
          if (!Array.isArray(chunks)) {
            throw new SyntaxError("Chunks must be a JSON array")
          }
          body = {
            profile_id: id,
            user_query: fullUserQuery,
            chunks,
            context_text: fullContextText,
            llm_response: fullLlm,
          }
          break
        }
        default: {
          setTesting(false)
          return
        }
      }
    } catch (e) {
      setTesting(false)
      setTestError(e instanceof SyntaxError ? `Invalid JSON: ${e.message}` : "Invalid request body")
      return
    }

    try {
      const data = await apiPost<unknown>(path, body, { headers: authHeaders })
      setResult(data)
    } catch (e) {
      setTestError(e instanceof Error ? e.message : "Request failed")
    } finally {
      setTesting(false)
    }
  }

  if (!id) {
    return <p className="text-danger">Missing profile id</p>
  }

  const fieldLabel = "block text-sm font-medium text-ink mb-1.5"
  const fieldArea = "pg-textarea"
  const fieldMono = "pg-textarea font-mono text-xs"

  return (
    <div className="space-y-8 max-w-3xl">
      <PageHeader
        eyebrow="Integration"
        title="Test endpoints"
        subtitle="Send real requests against your published profile using the bearer token from the dashboard."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to={`/profiles/${id}/endpoints`} className="pg-btn-secondary text-sm py-2">
              Dashboard
            </Link>
            <Link to={`/profiles/${id}/general`} className="pg-btn-ghost text-sm py-2">
              General
            </Link>
          </div>
        }
      />

      {loadError ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{loadError}</div>
      ) : null}
      {!profile && !loadError ? (
        <div className="pg-card flex items-center gap-3 px-5 py-6">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-line border-t-brand" aria-hidden />
          <p className="text-sm text-ink-muted">Loading profile…</p>
        </div>
      ) : null}

      {profile && profile.status !== "published" && (
        <p className="rounded-xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm text-warn">
          Publish this profile to obtain a bearer token. Testing requires a published profile.
        </p>
      )}

      {profile && profile.status === "published" && profile.endpoint_token && (
        <>
          <div className="pg-card p-5 space-y-4">
            <div>
              <label htmlFor="endpoint-select" className={fieldLabel}>
                Endpoint
              </label>
              <select
                id="endpoint-select"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value as ValidateEndpoint)}
                className="pg-select max-w-md"
              >
                <option value="input">POST /validate/input — user input</option>
                <option value="retrieval">POST /validate/retrieval — retrieved chunks</option>
                <option value="document_ingestion">POST /validate/document-ingestion — raw document bytes</option>
                <option value="ingestion_chunk">POST /validate/ingestion-chunk — chunk quality (ingestion)</option>
                <option value="context">POST /validate/context — context text</option>
                <option value="output">POST /validate/output — query + context + LLM reply</option>
                <option value="full">POST /validate/full — full pipeline</option>
              </select>
            </div>

            {endpoint === "input" && (
              <div>
                <label htmlFor="input-text" className={fieldLabel}>
                  Text
                </label>
                <textarea
                  id="input-text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  rows={5}
                  className={fieldArea}
                  placeholder="User message to validate"
                />
              </div>
            )}

            {(endpoint === "retrieval" || endpoint === "ingestion_chunk") && (
              <div>
                <label htmlFor="retrieval-chunks" className={fieldLabel}>
                  Chunks (JSON array)
                </label>
                <textarea
                  id="retrieval-chunks"
                  value={retrievalChunksJson}
                  onChange={(e) => setRetrievalChunksJson(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  className={fieldMono}
                />
                <p className="mt-1 text-xs text-ink-muted">
                  Each item needs a &quot;text&quot; field; &quot;metadata&quot; is optional.
                </p>
              </div>
            )}

            {endpoint === "document_ingestion" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="doc-filename" className={fieldLabel}>
                    Filename
                  </label>
                  <input
                    id="doc-filename"
                    type="text"
                    value={docFilename}
                    onChange={(e) => setDocFilename(e.target.value)}
                    className="pg-input w-full max-w-lg"
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label htmlFor="doc-mime" className={fieldLabel}>
                    MIME type (optional)
                  </label>
                  <input
                    id="doc-mime"
                    type="text"
                    value={docMime}
                    onChange={(e) => setDocMime(e.target.value)}
                    className="pg-input w-full max-w-lg"
                    placeholder="text/plain"
                    autoComplete="off"
                  />
                </div>
                <div>
                  <label htmlFor="doc-b64" className={fieldLabel}>
                    content_base64
                  </label>
                  <textarea
                    id="doc-b64"
                    value={docBase64}
                    onChange={(e) => setDocBase64(e.target.value)}
                    rows={4}
                    spellCheck={false}
                    className={fieldMono}
                    placeholder="Standard base64 of raw file bytes"
                  />
                </div>
              </div>
            )}

            {endpoint === "context" && (
              <div>
                <label htmlFor="context-text" className={fieldLabel}>
                  Context text
                </label>
                <textarea
                  id="context-text"
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  rows={6}
                  className={fieldArea}
                />
              </div>
            )}

            {endpoint === "output" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="out-query" className={fieldLabel}>
                    User query
                  </label>
                  <textarea
                    id="out-query"
                    value={outUserQuery}
                    onChange={(e) => setOutUserQuery(e.target.value)}
                    rows={2}
                    className={fieldArea}
                  />
                </div>
                <div>
                  <label htmlFor="out-ctx" className={fieldLabel}>
                    Retrieved context
                  </label>
                  <textarea
                    id="out-ctx"
                    value={outRetrieved}
                    onChange={(e) => setOutRetrieved(e.target.value)}
                    rows={3}
                    className={fieldArea}
                  />
                </div>
                <div>
                  <label htmlFor="out-llm" className={fieldLabel}>
                    LLM response
                  </label>
                  <textarea
                    id="out-llm"
                    value={outLlm}
                    onChange={(e) => setOutLlm(e.target.value)}
                    rows={4}
                    className={fieldArea}
                  />
                </div>
              </div>
            )}

            {endpoint === "full" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="full-query" className={fieldLabel}>
                    User query
                  </label>
                  <textarea
                    id="full-query"
                    value={fullUserQuery}
                    onChange={(e) => setFullUserQuery(e.target.value)}
                    rows={2}
                    className={fieldArea}
                  />
                </div>
                <div>
                  <label htmlFor="full-chunks" className={fieldLabel}>
                    Chunks (JSON array)
                  </label>
                  <textarea
                    id="full-chunks"
                    value={fullChunksJson}
                    onChange={(e) => setFullChunksJson(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    className={fieldMono}
                  />
                </div>
                <div>
                  <label htmlFor="full-ctx" className={fieldLabel}>
                    Context text
                  </label>
                  <textarea
                    id="full-ctx"
                    value={fullContextText}
                    onChange={(e) => setFullContextText(e.target.value)}
                    rows={3}
                    className={fieldArea}
                  />
                </div>
                <div>
                  <label htmlFor="full-llm" className={fieldLabel}>
                    LLM response
                  </label>
                  <textarea
                    id="full-llm"
                    value={fullLlm}
                    onChange={(e) => setFullLlm(e.target.value)}
                    rows={3}
                    className={fieldArea}
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="pg-btn-primary disabled:opacity-50"
            >
              {testing ? "Testing…" : "Test"}
            </button>
          </div>

          {testError ? (
            <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger whitespace-pre-wrap">
              {testError}
            </div>
          ) : null}

          {result !== null ? (
            <div className="pg-card p-5">
              <h2 className="text-sm font-semibold text-ink-muted mb-3 font-display">Response</h2>
              <pre className="text-xs overflow-x-auto text-ink font-mono whitespace-pre-wrap break-all max-h-[480px] overflow-y-auto pg-scroll">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          ) : null}
        </>
      )}
    </div>
  )
}
