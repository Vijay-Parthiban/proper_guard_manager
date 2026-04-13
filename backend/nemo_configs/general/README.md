# NeMo Guardrails bundle (`general`)

This folder is loaded at runtime when a profile has `nemo.enabled` and the `nemoguardrails` package is installed, and `nemo.config_template` is `general` (mirrored under `finance/`, `hr/`, `medical/`).

- `config.yml` — Colang 2.x, models entry with `engine: properly_litellm` (LiteLLM via LangChain adapter).
- `rails.co` — input and output rail flows calling custom actions.
- `actions.py` — `@action` implementations that compose Guardrails AI, LLM Guard, and `NeMoProvider` judges.
- `config.py` — `init(rails)` registers the `properly_litellm` chat provider.

See `docs/superpowers/specs/2026-04-06-nemo-sdk-composition-design.md` for architecture and dependency notes.
