# Hybrid orchestration: NeMo vs standalone (stateless validation)

## Summary

This document specifies the **recommended dual-orchestrator** model for v1: **stateless validation only** across four stages (**input**, **retrieval chunks**, **context**, **output**). There is **no** Colang multi-turn dialog product surface in v1.

- **NeMo disabled** (`profile.config.nemo.enabled == false`): a **custom Python pipeline** calls **official** Guardrails AI (`Guard` + hub validators when installed) and **Protect AI LLM Guard** (`scan_prompt` / `scan_output` with preset scanners) **directly** as peers (no `LLMRails`, no Colang). **LiteLLM** backs NeMo judges and Guardrails validators that need an LLM; default LLM Guard scanners use **local** Hugging Face / tiktoken models.

- **NeMo enabled** (`nemo.enabled == true`): **`nemoguardrails` `LLMRails`** is the **sole orchestrator** for NeMo-stage work. **Guardrails AI** and **LLM Guard** run **inside** NeMo as **custom actions** when the profile selects them. The outer FastAPI pipeline **must not** duplicate GR / LLM Guard ordering when NeMo owns that stage.

**Relationship to prior work:** Operational detail is in [2026-04-06-nemo-sdk-composition-design.md](./2026-04-06-nemo-sdk-composition-design.md). The former `compose_*` fields on `NeMoConfig` are **removed**; gating uses **`guardrails_ai` / `llm_guard`** only (legacy JSON keys `llama_guard` / `llama_guard_model_id` migrate on load). `NeMoConfig.extra="ignore"` strips any legacy `compose_*` keys from stored profiles.

**Guardrails Hub:** Hub validator classes are resolved from `guardrails.hub` after `guardrails hub install hub://...` (or equivalent). Without installs, LLM-based validators fall back to the app’s **LiteLLM JSON judge** path. See [Guardrails Hub](https://hub.guardrailsai.com/).

---

## Goals and non-goals

| In scope (v1) | Out of scope (v1) |
| --- | --- |
| Same HTTP/API surface for the four validation stages | Full Colang dialog loop, chat session state |
| Deterministic, stateless request/response per call | User-managed conversation memory as a product feature |
| Official Guardrails AI (`Guard`, hub validators, documented APIs) | Ad-hoc duplicate orchestration outside NeMo when NeMo is on |
| Protect AI **llm-guard** preset scanners (documented `scan_prompt` / `scan_output`) | Per-scanner picker in UI (phase 2) |
| Plugin-style extension for more frameworks later | Full marketplace or dynamic third-party loading |

---

## Orchestration matrix

| Condition | Orchestrator | Guardrails AI | LLM Guard | NeMo native rails (topic, jailbreak, etc.) |
| --- | --- | --- | --- | --- |
| `nemo.enabled == false` | `ValidationPipeline` (Python) | Standalone provider if `guardrails_ai.enabled` | Standalone provider if `llm_guard.enabled` (respect input/output flags) | Not used |
| `nemo.enabled == true` and SDK available | `NeMoRailsRuntime` / `LLMRails` | Inside Colang as actions, if `guardrails_ai.enabled` | Inside Colang as actions, if `llm_guard.enabled` | Per `NeMoConfig` rail toggles and template |

**Master switch:** `profile.config.nemo.enabled`.

**Framework selection:** Reuse `guardrails_ai.enabled` and `llm_guard.enabled` (and `run_on_input` / `run_on_output` for LLM Guard) so UX stays one profile shape; implementation maps them to **standalone calls** vs **NeMo action registration / no-op**.

**No double execution:** When NeMo is on and a framework is enabled for a given stage, the **outer** pipeline skips the corresponding standalone step (`_skip_*` helpers in `backend/core/pipeline.py`).

---

## Stage mapping

External operations remain the four stateless stages. Each maps to Colang subflows when NeMo is on (exact flow names live in `backend/nemo_configs/<template>/`).

| API stage | NeMo off (Python order) | NeMo on (`LLMRails`) |
| --- | --- | --- |
| **Input** | GR (if enabled) → LLM Guard input (if enabled) → other checks | Input rail: optional GR action, optional LLM Guard action, NeMo input judges; abort/refuse on block |
| **Retrieval** | Per-chunk validators (GR/NeMo-style as today) | Retrieval rail keyed by validation kind / context: optional GR, NeMo retrieval judges |
| **Context** | PII / context validators (GR as today) | Context-oriented subflow or shared input-style rail per template |
| **Output** | LLM Guard output → GR output → NeMo output / facts (mirror current product order in Colang) | Output rail: ordered actions matching policy |

**Statelessness:** Each request supplies **messages + context** (and chunks for retrieval). Each validation invokes `LLMRails` **once per stage** (or equivalent `check_async` usage per NeMo docs). No reliance on server-side dialog history for correctness.

---

## Official stacks and LiteLLM

- **Guardrails AI:** Build **`Guard.for_string`** with hub **`Validator`** instances when installed; run **`parse`** in a thread pool. Validators that need an LLM receive **`litellm_params`** (model, `api_base`, `api_key`) from app settings. If hub modules are missing or `parse` fails, fall back to the existing **LiteLLM JSON judge** implementation.

- **LLM Guard:** **`llm-guard`** package; preset **input** scanners (e.g. `PromptInjection`, `Toxicity`, `TokenLimit`) and **output** `Toxicity`. These use **local** inference by default (model downloads on first use), not LiteLLM. Profile field **`llm_guard_model_id`** is reserved for future LLM-backed scanners.

- **NeMo Guardrails:** Continue **direct** `nemoguardrails` usage: `RailsConfig` from path, cached `LLMRails`, custom LLM provider `properly_litellm` (existing adapter).

---

## Extensibility: framework adapter boundary

Introduce an internal **protocol** (or ABC), e.g. `FrameworkAdapter`, with:

- Stable **`id`** (e.g. `guardrails_ai`, `llm_guard`).
- **`standalone_run(stage, ctx, payload)`** — used when `nemo.enabled == false`.
- **`register_nemo_actions(rails)`** or equivalent — registers Colang-callable actions when NeMo loads the bundle.

New frameworks add a **new adapter module** and **registry entry**; the pipeline iterates registered adapters instead of growing a flat `if/elif` chain.

**Optional stricter policy:** Later frameworks could be **NeMo-only** until a standalone path is defined; the protocol still keeps one place to add `register_nemo_actions`.

---

## Implemented gating (current code)

1. **`nemo.enabled` + successful `nemoguardrails` import** → `NeMoRailsRuntime` / Colang for input, retrieval, context, and output (output pack includes NeMo output + facts rails as defined in actions).
2. **Outer skips:** `_skip_gr_input` / `_skip_gr_output` when SDK on and `guardrails_ai.enabled`; `_skip_llm_guard_*` when SDK on and `llm_guard` enabled for that direction. Context stage always uses `run_context_rail` when SDK on (standalone path remains PII-only GR when SDK off).
3. **Shared NeMo action bodies:** `backend/providers/nemo_colang_actions.py`; each bundle’s `actions.py` is a thin `@action` wrapper.

**OpenAI client factory:** `backend/services/openai_litellm_client.py` exposes sync/async OpenAI SDK clients with `base_url` pointed at the LiteLLM `/v1` endpoint for integrations that expect that shape.

---

## References

- [NeMo Guardrails process](https://docs.nvidia.com/nemo/guardrails/latest/user-guides/guardrails-process.html)
- Prior internal spec: [2026-04-06-nemo-sdk-composition-design.md](./2026-04-06-nemo-sdk-composition-design.md)
- [Protect AI llm-guard](https://github.com/protectai/llm-guard)
- [Guardrails Hub](https://hub.guardrailsai.com/)
