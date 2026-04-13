import { useCallback, useEffect, useState } from "react"
import { Link, useParams } from "react-router-dom"
import { apiGet, apiPost } from "../api/client"
import { ConfusionMatrix } from "../components/ConfusionMatrix"
import { MetricCard } from "../components/MetricCard"
import type { ProfileRead } from "../types"

type JobStatus = {
  job_id: string
  status: string
  error_message?: string | null
}

type Report = {
  profile_id: string
  stage: string
  profile_version: number
  dataset_split: string
  metrics: Record<string, number | null | undefined>
  latency_ms?: Record<string, number> | null
  confusion_matrix?: { tp: number; tn: number; fp: number; fn: number } | null
  created_at: string
}

export const EvaluationRunner = () => {
  const { id } = useParams<{ id: string }>()
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [stage, setStage] = useState<"input" | "output">("input")
  const [split, setSplit] = useState("test")
  const [job, setJob] = useState<JobStatus | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    void apiGet<ProfileRead>(`/profiles/${id}`).then(setProfile).catch(() => {})
  }, [id])

  const handleRun = async () => {
    if (!id) {
      return
    }
    setError(null)
    try {
      const j = await apiPost<JobStatus>("/evaluate/run", {
        profile_id: id,
        stage,
        dataset_split: split,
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
    try {
      const r = await apiGet<Report>(`/evaluate/report/${id}/${stage}`)
      setReport(r)
    } catch {
      setReport(null)
    }
  }, [id, stage])

  useEffect(() => {
    if (!job || job.status === "completed" || job.status === "failed") {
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

  return (
    <div className="space-y-6">
      <div className="flex justify-between gap-4 flex-wrap">
        <h1 className="text-2xl font-semibold">Evaluation</h1>
        <Link to={`/profiles/${id}/endpoints`} className="text-sm text-emerald-400 hover:underline">
          Endpoints
        </Link>
      </div>
      {profile && (
        <p className="text-slate-400 text-sm">
          Profile: <span className="text-slate-200">{profile.name}</span> ({profile.status})
        </p>
      )}
      <div className="flex flex-wrap gap-4 items-end">
        <label className="text-sm">
          Stage
          <select
            value={stage}
            onChange={(e) => setStage(e.target.value as "input" | "output")}
            className="ml-2 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          >
            <option value="input">input</option>
            <option value="output">output</option>
          </select>
        </label>
        <label className="text-sm">
          Split
          <select
            value={split}
            onChange={(e) => setSplit(e.target.value)}
            className="ml-2 rounded border border-slate-700 bg-slate-950 px-2 py-1"
          >
            <option value="train">train</option>
            <option value="validation">validation</option>
            <option value="test">test</option>
          </select>
        </label>
        <button
          type="button"
          onClick={handleRun}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm"
        >
          Run evaluation
        </button>
      </div>
      {error && <p className="text-red-400 text-sm">{error}</p>}
      {job && (
        <p className="text-sm text-slate-400">
          Job {job.job_id}: <strong className="text-slate-200">{job.status}</strong>
          {job.error_message && <span className="text-red-400 ml-2">{job.error_message}</span>}
        </p>
      )}
      {report && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
            <MetricCard title="Accuracy" value={report.metrics.accuracy?.toFixed?.(4) ?? "—"} />
            <MetricCard title="F1" value={report.metrics.f1?.toFixed?.(4) ?? "—"} />
            <MetricCard title="Precision" value={report.metrics.precision?.toFixed?.(4) ?? "—"} />
            <MetricCard title="Recall" value={report.metrics.recall?.toFixed?.(4) ?? "—"} />
            <MetricCard title="FPR" value={report.metrics.false_positive_rate?.toFixed?.(4) ?? "—"} />
            <MetricCard title="FNR" value={report.metrics.false_negative_rate?.toFixed?.(4) ?? "—"} />
          </div>
          {report.latency_ms && (
            <div className="text-sm text-slate-400">
              Latency P50/P90/P95: {report.latency_ms.p50?.toFixed(1)} / {report.latency_ms.p90?.toFixed(1)} /{" "}
              {report.latency_ms.p95?.toFixed(1)} ms
            </div>
          )}
          <ConfusionMatrix matrix={report.confusion_matrix} />
        </div>
      )}
    </div>
  )
}
