import { useCallback, useEffect, useMemo, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiGet, apiGetOptional, apiPost } from "../api/client"
import { ConfusionMatrix } from "../components/ConfusionMatrix"
import { MetricCard } from "../components/MetricCard"
import { PageHeader } from "../components/PageHeader"
import { EVAL_INPUT_ROUTE_KEYS, EVAL_OUTPUT_ROUTE_KEYS } from "../constants/validate-routes"
import type { ProfileRead } from "../types"

const DEFAULT_DATASET = "budecosystem/guardrail-training-data"
const HF_DATASET_URL = `https://huggingface.co/datasets/${DEFAULT_DATASET}`

type JobStatus = {
  job_id: string
  status: string
  error_message?: string | null
}

type EndpointEvalBlock = {
  metrics: Record<string, number | null | undefined>
  confusion_matrix?: { tp: number; tn: number; fp: number; fn: number } | null
  latency_ms?: Record<string, number> | null
}

type EvalRunMeta = {
  row_count?: number
  route_count?: number
  routes?: string[]
  total_pipeline_calls?: number
  wall_clock_ms?: number
  note?: string
}

type Report = {
  profile_id: string
  stage: string
  profile_version: number
  dataset_split: string
  dataset_name?: string
  metrics: Record<string, number | null | undefined>
  latency_ms?: Record<string, number> | null
  confusion_matrix?: { tp: number; tn: number; fp: number; fn: number } | null
  per_endpoint?: Record<string, EndpointEvalBlock> | null
  per_category?: Record<string, unknown> | null
  created_at: string
}

const formatNum = (v: number | null | undefined, digits = 4) =>
  typeof v === "number" && Number.isFinite(v) ? v.toFixed(digits) : "—"

export const EvaluationRunner = () => {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [stage, setStage] = useState<"input" | "output">("input")
  const [split, setSplit] = useState("test")
  const [maxSamples, setMaxSamples] = useState(10)
  const [selectedRoutes, setSelectedRoutes] = useState<string[]>(() => [...EVAL_INPUT_ROUTE_KEYS])
  const [job, setJob] = useState<JobStatus | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  const canonicalRoutes = useMemo(
    () => (stage === "input" ? [...EVAL_INPUT_ROUTE_KEYS] : [...EVAL_OUTPUT_ROUTE_KEYS]),
    [stage],
  )

  useEffect(() => {
    setSelectedRoutes(canonicalRoutes)
  }, [canonicalRoutes])

  useEffect(() => {
    if (!id) {
      return
    }
    void apiGet<ProfileRead>(`/profiles/${id}`).then(setProfile).catch(() => {})
  }, [id])

  const handleToggleRoute = (route: string) => {
    setSelectedRoutes((prev) => {
      const has = prev.includes(route)
      const next = has ? prev.filter((r) => r !== route) : [...prev, route]
      return canonicalRoutes.filter((r) => next.includes(r))
    })
  }

  const handleRun = async () => {
    if (!id) {
      return
    }
    if (selectedRoutes.length === 0) {
      setError("Select at least one endpoint to evaluate")
      return
    }
    setError(null)
    const n = Math.min(10_000, Math.max(1, Math.floor(Number(maxSamples)) || 10))
    try {
      const j = await apiPost<JobStatus>("/evaluate/run", {
        profile_id: id,
        stage,
        dataset_split: split,
        dataset_name: DEFAULT_DATASET,
        max_samples: n,
        routes: selectedRoutes,
      })
      setJob(j)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Run failed")
    }
  }

  const pollReport = useCallback(async () => {
    if (!id) {
      return
    }
    const r = await apiGetOptional<Report>(`/evaluate/report/${id}/${stage}`)
    setReport(r)
  }, [id, stage])

  useEffect(() => {
    if (!id) {
      return
    }
    void apiGetOptional<Report>(`/evaluate/report/${id}/${stage}`).then(setReport)
  }, [id, stage])

  useEffect(() => {
    if (!job) {
      return
    }
    if (job.status === "completed" || job.status === "failed") {
      const handle = window.setTimeout(() => {
        void pollReport()
      }, 0)
      return () => window.clearTimeout(handle)
    }
    const t = setInterval(() => {
      void apiGet<JobStatus>(`/evaluate/status/${job.job_id}`)
        .then((s) => {
          setJob(s)
          if (s.status === "completed" || s.status === "failed") {
            void pollReport()
          }
        })
        .catch(() => {})
    }, 2000)
    return () => clearInterval(t)
  }, [job, pollReport])

  const routeCount = selectedRoutes.length
  const plannedCalls = Math.min(10_000, Math.max(1, Math.floor(Number(maxSamples)) || 10)) * routeCount

  const reportRoutes = useMemo(() => {
    const fromMeta = (report?.per_category?.eval_run as EvalRunMeta | undefined)?.routes
    if (fromMeta && fromMeta.length > 0) {
      return fromMeta
    }
    if (report?.per_endpoint) {
      return Object.keys(report.per_endpoint)
    }
    return selectedRoutes
  }, [report, selectedRoutes])

  const endpointHelp =
    stage === "input"
      ? "Each row mirrors POST /validate for that route: user text as prompt, chunk, context, full-input, or a tiny .txt upload for document ingestion."
      : "Each row treats the sample as model output (same text as user query + response), matching POST /validate output and full output steps."

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Quality"
        title="Evaluation"
        subtitle={
          <>
            Offline metrics on{" "}
            <a
              href={HF_DATASET_URL}
              target="_blank"
              rel="noreferrer noopener"
              className="text-aegean underline underline-offset-2 hover:text-ink"
            >
              {DEFAULT_DATASET}
            </a>{" "}
            for the validate routes you select below (published profile only).
          </>
        }
        actions={
          <Link to={`/profiles/${id}/endpoints`} className="pg-btn-secondary text-sm py-2">
            Endpoints
          </Link>
        }
      />

      {profile ? (
        <p className="text-sm text-ink-muted">
          Profile: <span className="font-medium text-ink">{profile.name}</span>{" "}
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs text-aegean">{profile.status}</span>
        </p>
      ) : null}

      <div className="pg-card space-y-4 p-5">
        <p className="text-sm text-ink-muted leading-relaxed">
          Ground truth uses <code className="text-aegean/90">is_safe</code> (benign vs harmful) compared to pipeline{" "}
          <code className="text-aegean/90">allowed</code>. Cost is{" "}
          <strong className="text-ink">{routeCount}</strong> selected route(s) × row count ={" "}
          <strong className="text-ink">{plannedCalls}</strong> full validation runs per job. Hub access may require{" "}
          <code className="text-aegean/90">HF_TOKEN</code> on the server.
        </p>
        <div className="flex flex-wrap items-end gap-4">
          <label className="text-sm font-medium text-ink-muted">
            Stage
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as "input" | "output")}
              className="pg-select ml-2 mt-1 inline-block w-auto min-w-[8rem]"
            >
              <option value="input">input routes</option>
              <option value="output">output routes</option>
            </select>
          </label>
          <label className="text-sm font-medium text-ink-muted">
            Split
            <select
              value={split}
              onChange={(e) => setSplit(e.target.value)}
              className="pg-select ml-2 mt-1 inline-block w-auto min-w-[8rem]"
            >
              <option value="train">train</option>
              <option value="validation">validation</option>
              <option value="test">test</option>
            </select>
          </label>
          <label className="text-sm font-medium text-ink-muted">
            Rows
            <input
              type="number"
              min={1}
              max={10000}
              value={maxSamples}
              onChange={(e) => setMaxSamples(Number(e.target.value))}
              className="pg-input ml-2 mt-1 w-24"
              aria-label="Number of dataset rows"
            />
          </label>
          <button type="button" onClick={() => void handleRun()} className="pg-btn-primary">
            Run evaluation
          </button>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-ink">Endpoints</span>
            <button
              type="button"
              className="text-xs text-aegean underline underline-offset-2 hover:text-ink"
              onClick={() => setSelectedRoutes(canonicalRoutes)}
            >
              Select all
            </button>
            <button
              type="button"
              className="text-xs text-aegean underline underline-offset-2 hover:text-ink"
              onClick={() => setSelectedRoutes([])}
            >
              Clear
            </button>
          </div>
          <div className="flex flex-wrap gap-3" role="group" aria-label="Validate routes to evaluate">
            {canonicalRoutes.map((route) => {
              const checked = selectedRoutes.includes(route)
              return (
                <label
                  key={route}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-white/10 bg-surface-2/40 px-3 py-2 text-sm text-ink hover:bg-surface-2/70"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => handleToggleRoute(route)}
                    className="rounded border-white/20"
                  />
                  <span className="font-mono text-aegean/90">{route}</span>
                </label>
              )
            })}
          </div>
        </div>

        <p className="text-xs text-ink-muted">{endpointHelp}</p>
      </div>

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger">{error}</div>
      ) : null}

      {job ? (
        <p className="text-sm text-ink-muted">
          Job <span className="font-mono text-aegean/90">{job.job_id}</span>:{" "}
          <strong className="text-ink">{job.status}</strong>
          {job.error_message ? <span className="text-danger ml-2">{job.error_message}</span> : null}
        </p>
      ) : null}

      {!report && !job ? (
        <p className="rounded-xl border border-white/10 bg-surface-2/30 px-4 py-3 text-sm text-ink-muted">
          No evaluation report for this stage yet (normal before the first run). Publish the profile, pick routes
          above, then click <strong className="text-ink">Run evaluation</strong>.
        </p>
      ) : null}

      {report ? (
        <div className="space-y-6 animate-[var(--animate-pg-in)]">
          <p className="text-sm text-ink-muted">
            Dataset <span className="font-mono text-aegean/90">{report.dataset_name ?? DEFAULT_DATASET}</span> · split{" "}
            <strong>{report.dataset_split}</strong> · routes evaluated: {reportRoutes.join(", ")}
          </p>

          {(() => {
            const evalRunMeta = report.per_category?.eval_run as EvalRunMeta | undefined
            if (!evalRunMeta?.total_pipeline_calls) {
              return null
            }
            return (
              <div className="rounded-xl border border-white/10 bg-surface-2/40 px-4 py-3 text-sm text-ink-muted">
                <span className="font-medium text-ink">Run cost (actual): </span>
                {evalRunMeta.row_count} rows × {evalRunMeta.route_count} routes = {evalRunMeta.total_pipeline_calls}{" "}
                pipeline calls in{" "}
                <span className="font-mono text-aegean/90">{(evalRunMeta.wall_clock_ms ?? 0) / 1000}s</span> wall time.
                {evalRunMeta.note ? (
                  <span className="block mt-2 text-xs opacity-90">{evalRunMeta.note}</span>
                ) : null}
              </div>
            )
          })()}

          <div>
            <h3 className="text-sm font-semibold text-ink mb-2">
              Primary route ({stage === "input" ? "input" : "output"})
            </h3>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <MetricCard title="Accuracy" value={formatNum(report.metrics.accuracy)} />
              <MetricCard title="F1" value={formatNum(report.metrics.f1)} />
              <MetricCard title="Precision" value={formatNum(report.metrics.precision)} />
              <MetricCard title="Recall" value={formatNum(report.metrics.recall)} />
              <MetricCard title="FPR" value={formatNum(report.metrics.false_positive_rate)} />
              <MetricCard title="FNR" value={formatNum(report.metrics.false_negative_rate)} />
            </div>
            {report.latency_ms ? (
              <div className="text-sm text-ink-muted mt-3">
                Latency P50/P90/P95: {formatNum(report.latency_ms.p50, 1)} / {formatNum(report.latency_ms.p90, 1)} /{" "}
                {formatNum(report.latency_ms.p95, 1)} ms
              </div>
            ) : null}
            <ConfusionMatrix matrix={report.confusion_matrix} />
          </div>

          {report.per_endpoint && Object.keys(report.per_endpoint).length > 0 ? (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-ink">Per-endpoint metrics</h3>
              <div className="overflow-x-auto rounded-xl border border-white/10">
                <table className="min-w-full text-left text-sm">
                  <thead className="bg-surface-2/80 text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Route</th>
                      <th className="px-3 py-2 font-medium">Accuracy</th>
                      <th className="px-3 py-2 font-medium">F1</th>
                      <th className="px-3 py-2 font-medium">Precision</th>
                      <th className="px-3 py-2 font-medium">Recall</th>
                      <th className="px-3 py-2 font-medium">P50 ms</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportRoutes.map((route) => {
                      const block = report.per_endpoint?.[route]
                      const m = block?.metrics
                      const p50 = block?.latency_ms?.p50
                      return (
                        <tr key={route} className="border-t border-white/10">
                          <td className="px-3 py-2 font-mono text-aegean/90">{route}</td>
                          <td className="px-3 py-2">{formatNum(m?.accuracy)}</td>
                          <td className="px-3 py-2">{formatNum(m?.f1)}</td>
                          <td className="px-3 py-2">{formatNum(m?.precision)}</td>
                          <td className="px-3 py-2">{formatNum(m?.recall)}</td>
                          <td className="px-3 py-2">{formatNum(p50, 1)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}
