import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { apiGet, apiPost, apiPut } from "../api/client"
import { LlmGuardConfigPanel } from "../components/LlmGuardConfigPanel"
import { NeMoConfigPanel } from "../components/NeMoConfigPanel"
import { ValidatorConfigFields } from "../components/ValidatorConfigFields"
import { ValidatorToggle } from "../components/ValidatorToggle"
import { buildDefaultValidators, mergeValidatorDefaults } from "../guardrails-defaults"
import type { GuardrailsValidatorItem, ProfileConfig, ProfileRead } from "../types"

const emptyConfig = (): ProfileConfig => ({
  default_on_fail: "block",
  short_circuit: true,
  collect_all_violations: false,
  models: { main_model_id: null, judge_model_id: null, llm_guard_model_id: null },
  nemo: {
    enabled: false,
    config_template: "general",
    input_rail: true,
    retrieval_rail: true,
    output_rail: true,
    facts_rail: true,
    permitted_topics: [],
    jailbreak_threshold: 0.7,
    application_context: "",
    input_instructions: "",
    retrieval_instructions: "",
    output_instructions: "",
    facts_instructions: "",
    retrieval_relevance_min: 0,
    output_toxicity_max: 1,
    facts_grounding_min: 0,
  },
  guardrails_ai: { enabled: false, validators: buildDefaultValidators() },
  llm_guard: {
    enabled: false,
    run_on_input: true,
    run_on_output: true,
    fail_fast: true,
    token_limit: 4096,
    injection_threshold: 0.92,
    toxicity_input_threshold: 0.5,
    toxicity_output_threshold: 0.7,
    input_scanners: [
      { name: "PromptInjection", enabled: true, params: { threshold: 0.92 } },
      { name: "Toxicity", enabled: true, params: { threshold: 0.5, match_type: "full" } },
      { name: "TokenLimit", enabled: true, params: { limit: 4096, encoding_name: "cl100k_base" } },
    ],
    output_scanners: [{ name: "Toxicity", enabled: true, params: { threshold: 0.7, match_type: "full" } }],
    output_include_sources_in_prompt: false,
  },
})

export const ProfileEditor = () => {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [profile, setProfile] = useState<ProfileRead | null>(null)
  const [cfg, setCfg] = useState<ProfileConfig>(emptyConfig())
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [domain, setDomain] = useState("")
  const [models, setModels] = useState<{ id: string; provider: string }[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      return
    }
    const load = async () => {
      try {
        const [p, m] = await Promise.all([
          apiGet<ProfileRead>(`/profiles/${id}`),
          apiGet<{ data: { id: string; provider: string }[] }>("/models"),
        ])
        setProfile(p)
        const base = emptyConfig()
        setCfg({
          ...base,
          ...p.config,
          models: { ...base.models, ...p.config.models },
          nemo: { ...base.nemo, ...p.config.nemo },
          llm_guard: {
            ...base.llm_guard,
            ...p.config.llm_guard,
            input_scanners: p.config.llm_guard.input_scanners ?? base.llm_guard.input_scanners,
            output_scanners: p.config.llm_guard.output_scanners ?? base.llm_guard.output_scanners,
          },
          guardrails_ai: {
            ...base.guardrails_ai,
            ...p.config.guardrails_ai,
            validators: mergeValidatorDefaults(p.config.guardrails_ai?.validators ?? []),
          },
        })
        setName(p.name)
        setDescription(p.description ?? "")
        setDomain(p.domain_label ?? "")
        setModels(m.data ?? [])
      } catch (e) {
        setError(e instanceof Error ? e.message : "Load failed")
      }
    }
    void load()
  }, [id])

  const modelOptions = useMemo(() => models.map((x) => x.id), [models])

  const handleSave = async () => {
    if (!id) {
      return
    }
    setError(null)
    try {
      await apiPut<ProfileRead>(`/profiles/${id}`, {
        name,
        description,
        domain_label: domain,
        config: cfg,
      })
      const p = await apiGet<ProfileRead>(`/profiles/${id}`)
      setProfile(p)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed")
    }
  }

  const handlePublish = async () => {
    if (!id) {
      return
    }
    await handleSave()
    try {
      const p = await apiPost<ProfileRead>(`/profiles/${id}/publish`, {})
      setProfile(p)
      navigate(`/profiles/${id}/endpoints`)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Publish failed")
    }
  }

  const updateValidator = (name: string, patch: Partial<GuardrailsValidatorItem>) => {
    setCfg((c) => ({
      ...c,
      guardrails_ai: {
        ...c.guardrails_ai,
        validators: c.guardrails_ai.validators.map((v) => {
          if (v.name !== name) {
            return v
          }
          const nextParams =
            patch.params !== undefined ? { ...v.params, ...patch.params } : v.params
          return { ...v, ...patch, params: nextParams }
        }),
      },
    }))
  }

  const steps = ["General", "Frameworks", "NeMo rails", "Guardrails AI", "LLM Guard", "Review"]

  if (!id) {
    return <p className="text-red-400">Missing profile id</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold">Edit profile</h1>
          <p className="text-slate-500 text-sm">Step {step + 1} of {steps.length}</p>
        </div>
        <Link to="/" className="text-sm text-emerald-400 hover:underline">
          Back to list
        </Link>
      </div>

      <div className="flex flex-wrap gap-2">
        {steps.map((s, i) => (
          <button
            key={s}
            type="button"
            onClick={() => setStep(i)}
            className={`text-xs px-2 py-1 rounded ${
              i === step ? "bg-emerald-700 text-white" : "bg-slate-800 text-slate-300"
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      {error && <p className="text-red-400 text-sm">{error}</p>}

      {step === 0 && (
        <div className="space-y-4 max-w-xl">
          <label className="block text-sm">
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Description
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 min-h-[80px]"
            />
          </label>
          <label className="block text-sm">
            Domain / use case
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={cfg.short_circuit}
              onChange={(e) => setCfg({ ...cfg, short_circuit: e.target.checked })}
            />
            Short-circuit on first violation
          </label>
        </div>
      )}

      {step === 1 && (
        <div className="space-y-3 max-w-xl">
          <p className="text-xs text-slate-500">
            Turn frameworks on here, then tune NeMo on the next step (presets, rails, models, thresholds).
          </p>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={cfg.nemo.enabled}
              onChange={(e) => setCfg({ ...cfg, nemo: { ...cfg.nemo, enabled: e.target.checked } })}
            />
            NeMo Guardrails (LLM rails)
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={cfg.guardrails_ai.enabled}
              onChange={(e) =>
                setCfg({ ...cfg, guardrails_ai: { ...cfg.guardrails_ai, enabled: e.target.checked } })
              }
            />
            Guardrails AI validators
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={cfg.llm_guard.enabled}
              onChange={(e) =>
                setCfg({ ...cfg, llm_guard: { ...cfg.llm_guard, enabled: e.target.checked } })
              }
            />
            LLM Guard (Protect AI)
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-4">
          {!cfg.nemo.enabled && (
            <p className="rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200/90">
              NeMo is <span className="font-medium">off</span> in Frameworks. You can still edit this page; rails run
              only after you enable NeMo there.
            </p>
          )}
          <NeMoConfigPanel
            nemo={cfg.nemo}
            onNemoChange={(nemo) => setCfg({ ...cfg, nemo })}
            modelOptions={modelOptions}
            models={cfg.models}
            onModelsChange={(patch) => setCfg({ ...cfg, models: { ...cfg.models, ...patch } })}
            domainLabel={domain}
          />
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 max-w-2xl">
          <p className="text-sm text-slate-400">
            Toggle validators and configure parameters. Names align with the{" "}
            <a
              className="text-emerald-400 hover:underline"
              href="https://hub.guardrailsai.com/"
              target="_blank"
              rel="noreferrer"
            >
              Guardrails Hub
            </a>{" "}
            (this app uses your judge model via LiteLLM for LLM validators; BanList uses fuzzy matching locally).
          </p>
          {!cfg.guardrails_ai.enabled && (
            <p className="text-amber-400/90 text-sm">Turn on &quot;Guardrails AI validators&quot; in Frameworks to enforce these at runtime.</p>
          )}
          {cfg.guardrails_ai.validators.map((v) => (
            <div key={v.name} className="border border-slate-800 rounded-lg p-3 space-y-2">
              <ValidatorToggle
                name={v.name}
                enabled={v.enabled}
                onChange={(on) => updateValidator(v.name, { enabled: on })}
              />
              <label className="text-xs text-slate-500">
                On fail
                <select
                  value={v.on_fail}
                  onChange={(e) => updateValidator(v.name, { on_fail: e.target.value })}
                  className="ml-2 rounded border border-slate-700 bg-slate-950 px-2 py-1"
                >
                  <option value="block">block</option>
                  <option value="fix">fix</option>
                  <option value="reask">reask</option>
                </select>
              </label>
              <ValidatorConfigFields v={v} onParamsChange={(p) => updateValidator(v.name, { params: p })} />
            </div>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-4 max-w-3xl">
          {!cfg.llm_guard.enabled && (
            <p className="rounded-lg border border-amber-800/60 bg-amber-950/30 px-4 py-3 text-sm text-amber-200/90">
              Turn on <span className="font-medium">LLM Guard</span> in Frameworks to enforce these scanners at runtime.
            </p>
          )}
          <p className="text-sm text-slate-400">
            Scanners run locally (Hugging Face, tiktoken, optional HTTP for URL checks).{" "}
            <span className="text-slate-200">llm_guard_model_id</span> on the Review step is reserved for future
            LiteLLM-routed scanners.
          </p>
          <LlmGuardConfigPanel
            llmGuard={cfg.llm_guard}
            onChange={(llm_guard) => setCfg({ ...cfg, llm_guard })}
          />
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4 max-w-xl">
          <h2 className="text-lg font-medium">Models (Groq / NVIDIA NIM)</h2>
          <p className="text-xs text-slate-500">
            Main and judge are also on the <span className="text-slate-400">NeMo rails</span> step. Use this page to
            double-check or set <span className="font-mono text-slate-400">llm_guard_model_id</span> for future use.
          </p>
          {(["main_model_id", "judge_model_id", "llm_guard_model_id"] as const).map((key) => (
            <label key={key} className="block text-sm">
              {key}
              <select
                value={cfg.models[key] ?? ""}
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    models: { ...cfg.models, [key]: e.target.value || null },
                  })
                }
                className="mt-1 w-full rounded border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs"
              >
                <option value="">—</option>
                {modelOptions.map((mid) => (
                  <option key={mid} value={mid}>
                    {mid}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <div className="rounded border border-slate-800 p-4 text-sm text-slate-400">
            <p>Status: {profile?.status}</p>
            <p>Version: {profile?.version}</p>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-2 rounded-lg bg-slate-700 hover:bg-slate-600 text-white text-sm"
        >
          Save draft
        </button>
        <button
          type="button"
          onClick={handlePublish}
          className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-sm"
        >
          Publish
        </button>
        {profile?.status === "published" && (
          <Link
            to={`/profiles/${id}/endpoints`}
            className="px-4 py-2 rounded-lg border border-slate-600 text-sm text-emerald-300"
          >
            Endpoint dashboard
          </Link>
        )}
      </div>
    </div>
  )
}
