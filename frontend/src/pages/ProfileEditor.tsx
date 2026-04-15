import { useEffect, useMemo, useState } from "react"
import { Link, useNavigate, useParams } from "react-router-dom"
import { apiGet, apiPost, apiPut } from "../api/client"
import { LlmGuardConfigPanel } from "../components/LlmGuardConfigPanel"
import { PageHeader } from "../components/PageHeader"
import { ValidatorConfigFields } from "../components/ValidatorConfigFields"
import { ValidatorToggle } from "../components/ValidatorToggle"
import { WizardStepper } from "../components/WizardStepper"
import { buildDefaultValidators, mergeValidatorDefaults } from "../guardrails-defaults"
import type { GuardrailsValidatorItem, ProfileConfig, ProfileRead } from "../types"

const emptyConfig = (): ProfileConfig => ({
  default_on_fail: "block",
  short_circuit: true,
  collect_all_violations: false,
  models: { main_model_id: null, judge_model_id: null, llm_guard_model_id: null },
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

const steps = ["General", "Frameworks", "Guardrails AI", "LLM Guard", "Review"] as const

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

  if (!id) {
    return <p className="text-danger">Missing profile id</p>
  }

  return (
    <div className="space-y-8 pb-28 md:pb-8">
      <PageHeader
        eyebrow="Configure"
        title={name || "Untitled profile"}
        subtitle={`Step ${step + 1} of ${steps.length} · Draft and publish when your guardrails are ready.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Link to="/" className="pg-btn-secondary text-sm py-2">
              All profiles
            </Link>
            {profile?.status === "published" ? (
              <Link to={`/profiles/${id}/endpoints`} className="pg-btn-primary text-sm py-2">
                Endpoints
              </Link>
            ) : null}
          </div>
        }
      />

      <div className="pg-card p-5 sm:p-6">
        <WizardStepper steps={steps} current={step} onStepChange={setStep} />
      </div>

      {error ? (
        <div className="rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </div>
      ) : null}

      {step === 0 && (
        <section className="pg-card p-6 space-y-5 max-w-xl animate-[var(--animate-pg-in)]">
          <h2 className="font-display text-lg font-semibold text-ink">Identity & behavior</h2>
          <label className="block text-sm font-medium text-ink-muted">
            Name
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="pg-input mt-1.5"
            />
          </label>
          <label className="block text-sm font-medium text-ink-muted">
            Description
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="pg-textarea mt-1.5"
            />
          </label>
          <label className="block text-sm font-medium text-ink-muted">
            Domain / use case
            <input
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="pg-input mt-1.5"
            />
          </label>
          <label className="flex items-center gap-3 text-sm text-ink cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.short_circuit}
              onChange={(e) => setCfg({ ...cfg, short_circuit: e.target.checked })}
              className="h-4 w-4 rounded border-line bg-surface-0 text-brand focus:ring-brand/40"
            />
            Short-circuit on first violation
          </label>
        </section>
      )}

      {step === 1 && (
        <section className="pg-card p-6 space-y-4 max-w-xl animate-[var(--animate-pg-in)]">
          <h2 className="font-display text-lg font-semibold text-ink">Frameworks</h2>
          <p className="text-xs text-ink-muted leading-relaxed">Enable the stacks you want at runtime — no YAML required.</p>
          <label className="flex items-center gap-3 rounded-xl border border-line bg-surface-0/80 px-4 py-3 cursor-pointer hover:border-line-bright transition-colors">
            <input
              type="checkbox"
              checked={cfg.guardrails_ai.enabled}
              onChange={(e) =>
                setCfg({ ...cfg, guardrails_ai: { ...cfg.guardrails_ai, enabled: e.target.checked } })
              }
              className="h-4 w-4 rounded border-line bg-surface-0 text-brand focus:ring-brand/40"
            />
            <span className="text-sm font-medium text-ink">Guardrails AI validators</span>
          </label>
          <label className="flex items-center gap-3 rounded-xl border border-line bg-surface-0/80 px-4 py-3 cursor-pointer hover:border-line-bright transition-colors">
            <input
              type="checkbox"
              checked={cfg.llm_guard.enabled}
              onChange={(e) =>
                setCfg({ ...cfg, llm_guard: { ...cfg.llm_guard, enabled: e.target.checked } })
              }
              className="h-4 w-4 rounded border-line bg-surface-0 text-brand focus:ring-brand/40"
            />
            <span className="text-sm font-medium text-ink">LLM Guard (Protect AI)</span>
          </label>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-4 max-w-3xl animate-[var(--animate-pg-in)]">
          <div className="rounded-xl border border-aegean/25 bg-surface-1/90 px-5 py-4">
            <p className="text-sm text-ink-muted leading-relaxed">
              Toggle validators and configure parameters. Names align with the{" "}
              <a
                className="text-aegean hover:underline font-medium"
                href="https://hub.guardrailsai.com/"
                target="_blank"
                rel="noreferrer"
              >
                Guardrails Hub
              </a>{" "}
              (this app uses your judge model via LiteLLM for LLM validators; BanList uses fuzzy matching locally).
            </p>
          </div>
          {!cfg.guardrails_ai.enabled && (
            <p className="rounded-xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm text-warn">
              Turn on &quot;Guardrails AI validators&quot; in Frameworks to enforce these at runtime.
            </p>
          )}
          <div className="space-y-4">
            {cfg.guardrails_ai.validators.map((v) => (
              <div key={v.name} className="pg-card p-5 space-y-3">
                <ValidatorToggle
                  name={v.name}
                  enabled={v.enabled}
                  onChange={(on) => updateValidator(v.name, { enabled: on })}
                />
                <label className="flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                  On fail
                  <select
                    value={v.on_fail}
                    onChange={(e) => updateValidator(v.name, { on_fail: e.target.value })}
                    className="pg-select max-w-[12rem] py-1.5 text-xs"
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
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4 max-w-4xl animate-[var(--animate-pg-in)]">
          {!cfg.llm_guard.enabled && (
            <p className="rounded-xl border border-warn/35 bg-warn/10 px-4 py-3 text-sm text-warn">
              Turn on <span className="font-semibold">LLM Guard</span> in Frameworks to enforce these scanners at runtime.
            </p>
          )}
          <p className="text-sm text-ink-muted leading-relaxed">
            Scanners run locally (Hugging Face, tiktoken, optional HTTP for URL checks).{" "}
            <span className="font-mono text-aegean/90">llm_guard_model_id</span> on the Review step is reserved for future
            LiteLLM-routed scanners.
          </p>
          <LlmGuardConfigPanel llmGuard={cfg.llm_guard} onChange={(llm_guard) => setCfg({ ...cfg, llm_guard })} />
        </section>
      )}

      {step === 4 && (
        <section className="pg-card p-6 space-y-5 max-w-xl animate-[var(--animate-pg-in)]">
          <h2 className="font-display text-lg font-semibold text-ink">Models (Groq / NVIDIA NIM)</h2>
          <p className="text-xs text-ink-muted leading-relaxed">
            Set models used by LLM-based validators. <span className="font-mono text-aegean/90">llm_guard_model_id</span> is
            reserved for future use.
          </p>
          {(["main_model_id", "judge_model_id", "llm_guard_model_id"] as const).map((key) => (
            <label key={key} className="block text-sm font-medium text-ink-muted">
              {key}
              <select
                value={cfg.models[key] ?? ""}
                onChange={(e) =>
                  setCfg({
                    ...cfg,
                    models: { ...cfg.models, [key]: e.target.value || null },
                  })
                }
                className="pg-select mt-1.5 font-mono text-xs"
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
          <div className="rounded-xl border border-line bg-surface-0/80 px-4 py-3 text-sm text-ink-muted space-y-1">
            <p>
              Status: <span className="text-ink font-medium">{profile?.status}</span>
            </p>
            <p>
              Version: <span className="font-mono text-aegean/90">{profile?.version}</span>
            </p>
          </div>
        </section>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-30 border-t border-line/90 bg-surface-0/95 px-4 py-3 backdrop-blur-md md:static md:z-0 md:border-0 md:bg-transparent md:backdrop-blur-none md:px-0">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => void handleSave()} className="pg-btn-secondary text-sm">
              Save draft
            </button>
            <button type="button" onClick={() => void handlePublish()} className="pg-btn-primary text-sm">
              Publish
            </button>
          </div>
          {profile?.status === "published" ? (
            <Link to={`/profiles/${id}/endpoints`} className="pg-btn-ghost text-sm">
              Open endpoint dashboard →
            </Link>
          ) : (
            <p className="text-xs text-ink-muted hidden sm:block">Publish issues an endpoint token for your API routes.</p>
          )}
        </div>
      </div>
    </div>
  )
}
