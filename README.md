# Guardrails Manager (local)

Control plane (React + Vite) and runtime plane (FastAPI) for LLM guardrail profiles. **All LLM chat traffic** (profile **main** and **judge** models, Guardrails LLM validators, and evaluation) goes through your **[LiteLLM Proxy](https://docs.litellm.ai/docs/proxy/docker_quick_start)** at `LITELLM_BASE_URL` using `POST /v1/chat/completions` and the proxy’s master key. Configure models on **Models & publish** using ids your proxy exposes (`GET /models` in this app is filtered — see below).

The API filters `/v1/models` to **Groq** (`groq/...`) and **NVIDIA NIM** (`nvidia_nim/...`) routes only (override with `LITELLM_EXTRA_ALLOWED_MODEL_IDS`).

## Prerequisites

- Python 3.12+
- Node 20+
- PostgreSQL (local or Docker with a published port)
- A running [LiteLLM Proxy](https://docs.litellm.ai/docs/proxy/docker_quick_start) (Docker or bare metal)

### Docker Compose (Postgres + LiteLLM) in this repo

See [docker-services/README.md](docker-services/README.md) for `llm-network`, `litellm_db` (:5432), and `litellm` (:4000) using [docker-services/litellm/guardrails_specific.yaml](docker-services/litellm/guardrails_specific.yaml). Full details: [litellm-postgres-docker.md](litellm-postgres-docker.md).

## Using Docker Postgres + LiteLLM already running

If Postgres and LiteLLM are containers with ports published to the host (for example `5432` and `4000`):

1. **Database** — Create an app database on that Postgres (once), e.g.  
   `docker exec -it litellm_db psql -U llmproxy -d postgres -c "CREATE DATABASE guardrails_manager;"`  
   Adjust user/host/password in `DATABASE_URL` to match your container (see `docker inspect <container>` if needed).

2. **LiteLLM** — Set `LITELLM_BASE_URL=http://127.0.0.1:4000` and `LITELLM_MASTER_KEY` to the same value as `general_settings.master_key` in the LiteLLM `config.yaml` **inside** the container.

3. **Model list** — Many proxies return **aliases** (e.g. `llama-3.3-70b-versatile`) instead of `groq/...` / `nvidia_nim/...` ids. This app includes a **default alias allowlist** for Groq + NVIDIA models; override with `LITELLM_EXTRA_ALLOWED_MODEL_IDS` (comma-separated), or set it to `-` to allow **only** ids that already start with `groq/` or `nvidia_nim/`. To print what your proxy returns:  
   `python scripts/discover_litellm_models.py` (run from repo root with `backend` on `PYTHONPATH` and `.env` in `backend/`).

## LiteLLM proxy (local example config)

Example config (see [`litellm/config.example.yaml`](litellm/config.example.yaml)):

```bash
set LITELLM_MASTER_KEY=sk-...
set GROQ_API_KEY=...
set NVIDIA_NIM_API_KEY=...
litellm --config litellm/config.example.yaml --port 4000
```

## Backend

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate   # Windows
pip install -r requirements.txt
copy ..\.env.example .env   # adjust DATABASE_URL and LiteLLM settings
uvicorn main:app --reload --host 0.0.0.0 --port 8000
```

- `GET /health` — liveness
- `GET /ready` — DB + LiteLLM connectivity
- `GET /models` — models from LiteLLM filtered to Groq/NIM
- `POST /profiles` — create profile (draft)
- `POST /validate/*` — runtime validation (published profile + bearer token)

## Frontend

```bash
cd frontend
copy ..\.env.example .env   # optional: set VITE_API_BASE_URL only if you want cross-origin API calls in dev
npm install
npm run dev
```

Open the URL Vite prints (often `http://localhost:5173`; the next free port is used if 5173 is busy). With the default **empty** `VITE_API_BASE_URL`, API requests go through **Vite’s proxy** to `http://127.0.0.1:8000`, so you do not need matching CORS origins for your dev port.

## Tests

```bash
cd backend
python -m pytest tests/ -q
```

## E2E (Playwright)

```bash
cd frontend
npx playwright install chromium
set CI=true
npm run test:e2e
```

`CI=true` forces Playwright to start the Vite dev server (see `frontend/playwright.config.ts`). With `reuseExistingServer`, you can run `npm run dev` first instead.
