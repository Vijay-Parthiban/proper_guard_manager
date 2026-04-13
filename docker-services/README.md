# Docker services (Postgres + LiteLLM)

Matches [litellm-postgres-docker.md](../litellm-postgres-docker.md).

## One-time: network

```bash
docker network create llm-network
```

## Start Postgres

```bash
cd docker-services/postgres
docker compose up -d
```

Optional: set `POSTGRES_PASSWORD` via environment or `postgres/.env` (Compose variable substitution).

## LiteLLM

```bash
cd docker-services/litellm
copy .env.example .env
# Edit .env: set GROQ_API_KEY / NVIDIA_NIM_API_KEY; keep DATABASE_URL host as litellm_db
docker compose up -d
```

Proxy: `http://localhost:4000`. Master key for API calls: see `general_settings.master_key` in [guardrails_specific.yaml](litellm/guardrails_specific.yaml) (default `sk-vj`).

## Guardrails Manager app database

Create a second database on the same Postgres (from host):

```bash
docker exec -it litellm_db psql -U llmproxy -d postgres -c "CREATE DATABASE guardrails_manager;"
```

Use in `backend/.env`:

`DATABASE_URL=postgresql+asyncpg://llmproxy:<password>@127.0.0.1:5432/guardrails_manager`

## Port conflicts

If `litellm` or `litellm_db` already exist from another project, either stop those containers or adjust `container_name` / ports in these compose files (not recommended unless you know the implications).
