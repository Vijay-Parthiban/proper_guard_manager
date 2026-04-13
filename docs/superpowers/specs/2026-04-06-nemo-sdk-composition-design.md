# NeMo Guardrails SDK + LiteLLM + composed Guardrails AI / LLM Guard

For the **hybrid orchestration** model (NeMo on vs off, framework toggles, no `compose_*` flags), see [2026-04-06-hybrid-orchestration-design.md](./2026-04-06-hybrid-orchestration-design.md).

## Summary

Profiles can enable the official `nemoguardrails` runtime (`LLMRails`) with Colang 2 flows and `config.yml` under `backend/nemo_configs/<template>/`. All NeMo-driven LLM calls use a LangChain `BaseChatModel` registered as engine `properly_litellm`, which delegates to the existing LiteLLM HTTP client. Guardrails AI and **LLM Guard** run **inside** Colang when enabled on the profile (`guardrails_ai.enabled`, `llm_guard.enabled` and input/output flags); shared logic lives in `backend/providers/nemo_colang_actions.py`. The FastAPI pipeline skips outer duplicate runs when the SDK path is active.

## Feature flag and schema (`NeMoConfig`)

| Field | Default | Role |
| --- | --- | --- |
| `enabled` | `false` | NeMo stages on; when `true` and `nemoguardrails` is importable, `LLMRails` is used; otherwise legacy `NeMoProvider` judges. |

`NeMoConfig` uses `extra="ignore"` so legacy stored keys (`compose_*`, `use_nemoguardrails_sdk`) under `nemo` are dropped on load. Framework toggles are `guardrails_ai` and `llm_guard` on `ProfileConfig` (legacy `llama_guard` JSON is migrated to `llm_guard` on parse).

## Config bundles and cache

- Bundles: `backend/nemo_configs/{general,finance,hr,medical}/` — same Colang and actions; domain preset still drives `application_context` from the profile JSON.
- `config.py` registers `ProperlyLiteLLMChatModel` via `register_chat_provider("properly_litellm", ...)`.
- `NeMoRailsRuntime` caches `LLMRails` instances keyed by `(config_template, fingerprint)` where the fingerprint is `mtime+size` of `config.yml`, `rails.co`, `actions.py`, and `config.py`.

## LiteLLM model resolution

Before each `generate_async`, the pipeline sets `nemo_llm_client_holder.set_resolved_model_id(judge_or_main)` so the chat adapter calls the correct LiteLLM model id.

## Pipeline gating (`ValidationPipeline`)

When `nemo.enabled` and `import nemoguardrails` succeeds:

- Input / context / retrieval / output stages call `NeMoRailsRuntime` instead of `NeMoProvider` for NeMo work.
- Outer Guardrails AI and LLM Guard steps are skipped when the corresponding `_skip_*` helper is true (SDK on + framework enabled for that stage).

If the SDK import fails, behavior falls back to legacy `NeMoProvider`.

## Dependencies and Windows

- Core app: `backend/requirements.txt` (includes `llm-guard`, `guardrails-ai`, `openai`).
- NeMo peers: `backend/requirements-nemo.txt` (install before or after `nemoguardrails` as documented in that file).
- On **Windows + Python 3.12**, PyPI `annoy` often has no wheel; use `annoy-mm` and `pip install nemoguardrails==0.21.0 --no-deps`, then install peers from `requirements-nemo.txt`.

## References

- [NeMo Guardrails process](https://docs.nvidia.com/nemo/guardrails/latest/user-guides/guardrails-process.html)
- [Rails configuration (YAML)](https://docs.nvidia.com/nemo/guardrails/latest/configure-rails/yaml-schema/guardrails-configuration/index.html)
- [Custom LLM providers](https://docs.nvidia.com/nemo/guardrails/latest/configure-rails/custom-initialization/custom-llm-providers.html)
- [Registering actions](https://docs.nvidia.com/nemo/guardrails/latest/configure-rails/actions/registering-actions.html)
