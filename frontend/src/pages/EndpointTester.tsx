import { useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiGet, apiPost } from "../api/client"
import type { ProfileRead } from "../types"

type ValidateEndpoint = "input" | "retrieval" | "context" | "output" | "full"

const endpointPaths: Record<ValidateEndpoint, string> = {
  input: "/validate/input",
  retrieval: "/validate/retrieval",
  context: "/validate/context",
  output: "/validate/output",
  full: "/validate/full",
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
        case "retrieval": {
          const chunks = JSON.parse(retrievalChunksJson) as unknown
          if (!Array.isArray(chunks)) {
            throw new SyntaxError("Chunks must be a JSON array")
          }
          body = { profile_id: id, chunks }
          break
        }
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
    return <p className="text-red-400">Missing profile id</p>
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-wrap justify-between items-center gap-4">
        <h1 className="text-2xl font-semibold">Test endpoints</h1>
        <div className="flex flex-wrap gap-3">
          <Link
            to={`/profiles/${id}/endpoints`}
            className="text-sm text-emerald-400 hover:underline focus:outline-none focus:ring-2 focus:ring-emerald-500 rounded"
          >
            Back to endpoint dashboard
          </Link>
          <Link
            to={`/profiles/${id}/edit`}
            className="text-sm text-slate-400 hover:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500 rounded"
          >
            Edit profile
          </Link>
        </div>
      </div>

      {loadError && <p className="text-red-400 text-sm">{loadError}</p>}
      {!profile && !loadError && <p className="text-slate-500">Loading…</p>}

      {profile && profile.status !== "published" && (
        <p className="text-amber-300 text-sm rounded-lg border border-amber-900/50 bg-amber-950/30 px-4 py-3">
          Publish this profile to obtain a bearer token. Testing requires a published profile.
        </p>
      )}

      {profile && profile.status === "published" && profile.endpoint_token && (
        <>
          <div className="rounded-lg border border-slate-800 bg-slate-900/40 p-4 space-y-4">
            <div>
              <label htmlFor="endpoint-select" className="block text-sm font-medium text-slate-300 mb-1.5">
                Endpoint
              </label>
              <select
                id="endpoint-select"
                value={endpoint}
                onChange={(e) => setEndpoint(e.target.value as ValidateEndpoint)}
                className="w-full max-w-md rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              >
                <option value="input">POST /validate/input — user input</option>
                <option value="retrieval">POST /validate/retrieval — retrieved chunks</option>
                <option value="context">POST /validate/context — context text</option>
                <option value="output">POST /validate/output — query + context + LLM reply</option>
                <option value="full">POST /validate/full — full pipeline</option>
              </select>
            </div>

            {endpoint === "input" && (
              <div>
                <label htmlFor="input-text" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Text
                </label>
                <textarea
                  id="input-text"
                  value={inputText}
                  onChange={(e) => setInputText(e.target.value)}
                  rows={5}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  placeholder="User message to validate"
                />
              </div>
            )}

            {endpoint === "retrieval" && (
              <div>
                <label htmlFor="retrieval-chunks" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Chunks (JSON array)
                </label>
                <textarea
                  id="retrieval-chunks"
                  value={retrievalChunksJson}
                  onChange={(e) => setRetrievalChunksJson(e.target.value)}
                  rows={10}
                  spellCheck={false}
                  className="w-full font-mono text-xs rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Each item needs a &quot;text&quot; field; &quot;metadata&quot; is optional.
                </p>
              </div>
            )}

            {endpoint === "context" && (
              <div>
                <label htmlFor="context-text" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Context text
                </label>
                <textarea
                  id="context-text"
                  value={contextText}
                  onChange={(e) => setContextText(e.target.value)}
                  rows={6}
                  className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                />
              </div>
            )}

            {endpoint === "output" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="out-query" className="block text-sm font-medium text-slate-300 mb-1.5">
                    User query
                  </label>
                  <textarea
                    id="out-query"
                    value={outUserQuery}
                    onChange={(e) => setOutUserQuery(e.target.value)}
                    rows={2}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label htmlFor="out-ctx" className="block text-sm font-medium text-slate-300 mb-1.5">
                    Retrieved context
                  </label>
                  <textarea
                    id="out-ctx"
                    value={outRetrieved}
                    onChange={(e) => setOutRetrieved(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label htmlFor="out-llm" className="block text-sm font-medium text-slate-300 mb-1.5">
                    LLM response
                  </label>
                  <textarea
                    id="out-llm"
                    value={outLlm}
                    onChange={(e) => setOutLlm(e.target.value)}
                    rows={4}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
              </div>
            )}

            {endpoint === "full" && (
              <div className="space-y-3">
                <div>
                  <label htmlFor="full-query" className="block text-sm font-medium text-slate-300 mb-1.5">
                    User query
                  </label>
                  <textarea
                    id="full-query"
                    value={fullUserQuery}
                    onChange={(e) => setFullUserQuery(e.target.value)}
                    rows={2}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label htmlFor="full-chunks" className="block text-sm font-medium text-slate-300 mb-1.5">
                    Chunks (JSON array)
                  </label>
                  <textarea
                    id="full-chunks"
                    value={fullChunksJson}
                    onChange={(e) => setFullChunksJson(e.target.value)}
                    rows={6}
                    spellCheck={false}
                    className="w-full font-mono text-xs rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label htmlFor="full-ctx" className="block text-sm font-medium text-slate-300 mb-1.5">
                    Context text
                  </label>
                  <textarea
                    id="full-ctx"
                    value={fullContextText}
                    onChange={(e) => setFullContextText(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
                <div>
                  <label htmlFor="full-llm" className="block text-sm font-medium text-slate-300 mb-1.5">
                    LLM response
                  </label>
                  <textarea
                    id="full-llm"
                    value={fullLlm}
                    onChange={(e) => setFullLlm(e.target.value)}
                    rows={3}
                    className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                  />
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => void handleTest()}
              disabled={testing}
              className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-sm font-medium focus:outline-none focus:ring-2 focus:ring-emerald-400"
            >
              {testing ? "Testing…" : "Test"}
            </button>
          </div>

          {testError && (
            <div className="rounded-lg border border-red-900/50 bg-red-950/30 px-4 py-3 text-sm text-red-300 whitespace-pre-wrap">
              {testError}
            </div>
          )}

          {result !== null && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-4">
              <h2 className="text-sm font-medium text-slate-400 mb-2">Response</h2>
              <pre className="text-xs overflow-x-auto text-slate-200 whitespace-pre-wrap break-all max-h-[480px] overflow-y-auto">
                {JSON.stringify(result, null, 2)}
              </pre>
            </div>
          )}
        </>
      )}
    </div>
  )
}
