import { useEffect, useMemo, useState } from "react"
import { apiGet } from "../api/client"
import { PageHeader } from "../components/PageHeader"
import type { LiteLLMModel, ModelsResponse } from "../types"

export const ModelBrowser = () => {
  const [models, setModels] = useState<LiteLLMModel[]>([])
  const [q, setQ] = useState("")
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const run = async () => {
      try {
        const res = await apiGet<ModelsResponse>("/models")
        setModels(res.data ?? [])
      } catch (e) {
        setError(e instanceof Error ? e.message : "Failed to load models")
      }
    }
    void run()
  }, [])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) {
      return models
    }
    return models.filter((m) => m.id.toLowerCase().includes(s))
  }, [models, q])

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Infrastructure"
        title="Model browser"
        subtitle={
          <>
            Models load from your LiteLLM proxy (<code className="font-mono text-aegean/90">GET /v1/models</code>),
            filtered to <strong className="text-ink">Groq</strong> and <strong className="text-ink">NVIDIA NIM</strong>{" "}
            only.
          </>
        }
      />

      <label className="block max-w-md text-sm font-medium text-ink-muted">
        Search
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pg-input mt-1.5"
          placeholder="Filter by model id…"
          aria-label="Filter models"
        />
      </label>

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      <div className="overflow-x-auto rounded-xl border border-line bg-surface-1/80 pg-scroll">
        <table className="min-w-full text-sm">
          <thead className="border-b border-line bg-surface-2/80 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
            <tr>
              <th className="px-4 py-3">Provider</th>
              <th className="px-4 py-3">Model id</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line/80">
            {filtered.map((m) => (
              <tr key={m.id} className="hover:bg-surface-0/50 transition-colors">
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                      m.provider === "groq"
                        ? "bg-[#6d28d9]/25 text-violet-200"
                        : "bg-aegean/15 text-aegean"
                    }`}
                  >
                    {m.provider}
                  </span>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-ink">{m.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && !error ? (
          <p className="p-6 text-center text-sm text-ink-muted">No models returned. Is LiteLLM running?</p>
        ) : null}
      </div>
    </div>
  )
}
