import { useEffect, useMemo, useState } from "react"
import { apiGet } from "../api/client"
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
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold">Model browser</h1>
      <p className="text-slate-400 text-sm max-w-2xl">
        Models are loaded from your LiteLLM proxy (<code className="text-emerald-400">GET /v1/models</code>), filtered to{" "}
        <strong className="text-slate-200">Groq</strong> and <strong className="text-slate-200">NVIDIA NIM</strong> only.
      </p>
      <label className="block text-sm text-slate-400">
        Search
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="mt-1 w-full max-w-md rounded border border-slate-700 bg-slate-950 px-3 py-2 text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
          placeholder="Filter by model id…"
          aria-label="Filter models"
        />
      </label>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      <div className="overflow-x-auto rounded-lg border border-slate-800">
        <table className="min-w-full text-sm">
          <thead className="bg-slate-900/80 text-left text-slate-400">
            <tr>
              <th className="px-3 py-2">Provider</th>
              <th className="px-3 py-2">Model id</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((m) => (
              <tr key={m.id} className="border-t border-slate-800">
                <td className="px-3 py-2">
                  <span
                    className={`text-xs px-2 py-0.5 rounded ${
                      m.provider === "groq" ? "bg-violet-900/50 text-violet-200" : "bg-cyan-900/50 text-cyan-200"
                    }`}
                  >
                    {m.provider}
                  </span>
                </td>
                <td className="px-3 py-2 font-mono text-xs">{m.id}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && !error && <p className="p-4 text-slate-500">No models returned. Is LiteLLM running?</p>}
      </div>
    </div>
  )
}
