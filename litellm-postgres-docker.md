# LiteLLM and PostgreSQL Docker services

This document describes how the **LiteLLM** proxy and **PostgreSQL** database are structured in this repository, how **keys and credentials** are used, and **how to run and access** each service from the host and from other containers.

---

## Table of contents

1. [Architecture overview](#architecture-overview)
2. [Repository layout](#repository-layout)
3. [Shared Docker network](#shared-docker-network)
4. [PostgreSQL service](#postgresql-service)
5. [LiteLLM service](#litellm-service)
6. [Keys, secrets, and configuration precedence](#keys-secrets-and-configuration-precedence)
7. [Bring-up procedure](#bring-up-procedure)
8. [How to access PostgreSQL](#how-to-access-postgresql)
9. [How to access LiteLLM](#how-to-access-litellm)
10. [Troubleshooting](#troubleshooting)
11. [Security notes](#security-notes)

---

## Architecture overview

PostgreSQL and LiteLLM are defined in **two separate** `docker-compose.yml` files. They do **not** share a single Compose project name; instead they attach to the **same external Docker bridge network** so LiteLLM can resolve the database by container name (`litellm_db`).

```mermaid
flowchart TB
  subgraph host [Host machine]
    CLI[CLI / apps on localhost]
  end
  subgraph net [Docker network: llm-network]
    PG[(litellm_db\nPostgres 16)]
    LM[litellm\nLiteLLM proxy]
  end
  CLI -->|":5432"| PG
  CLI -->|":4000"| LM
  LM -->|"DATABASE_URL\nhost litellm_db"| PG
```

| Service   | Compose path                    | Container name | Host port | Role                                      |
|-----------|---------------------------------|----------------|-----------|-------------------------------------------|
| Postgres  | `postgres/docker-compose.yml` | `litellm_db`   | 5432      | Persistent DB for LiteLLM proxy metadata |
| LiteLLM   | `litellm/docker-compose.yml`    | `litellm`      | 4000      | OpenAI-compatible LLM proxy + UI          |

---

## Repository layout

```
docker-services/
├── postgres/
│   └── docker-compose.yml      # Defines db service → container litellm_db
├── litellm/
│   ├── docker-compose.yml      # Defines litellm service
│   ├── .env                    # Secrets and DATABASE_URL (not committed if gitignored)
│   ├── guardrails_specific.yaml # Mounted as /app/config.yaml (active proxy config)
│   └── config.yaml             # Alternate config (not mounted by default)
└── docs/
    └── litellm-postgres-docker.md   # This file
```

**Important:** The running LiteLLM configuration is **`litellm/guardrails_specific.yaml`**, bind-mounted to `/app/config.yaml` inside the container. Changes to `litellm/config.yaml` alone do **not** affect the container unless you change the volume in `litellm/docker-compose.yml`.

---

## Shared Docker network

Both Compose files declare:

```yaml
networks:
  llm-network:
    external: true
```

That means:

- Compose **does not create** `llm-network` for you.
- You must create it **once** on the Docker host before starting either stack:

  ```bash
  docker network create llm-network
  ```

- Both `litellm_db` and `litellm` join this network and can reach each other by **DNS name** equal to the **container name** (`litellm_db`, `litellm`).

---

## PostgreSQL service

**File:** [`postgres/docker-compose.yml`](../postgres/docker-compose.yml)

| Property            | Value |
|---------------------|--------|
| Compose service key | `db` |
| Container name      | `litellm_db` |
| Image               | `postgres:16` |
| Volume              | Named volume `postgres_data` → `/var/lib/postgresql/data` |
| Host port           | `5432` → container `5432` |
| Restart policy      | `unless-stopped` |

### Built-in database credentials (from Compose `environment`)

These are used to initialize the Postgres instance the **first** time the data volume is created:

| Variable            | Example / placeholder   |
|---------------------|-------------------------|
| `POSTGRES_DB`       | `litellm`               |
| `POSTGRES_USER`     | `llmproxy`              |
| `POSTGRES_PASSWORD` | `your-strong-password`  |

**Note:** Replace `your-strong-password` with a strong secret in production, and keep the same value in LiteLLM’s `DATABASE_URL` (see below).

---

## LiteLLM service

**File:** [`litellm/docker-compose.yml`](../litellm/docker-compose.yml)

| Property         | Value |
|------------------|--------|
| Image            | `ghcr.io/berriai/litellm-database:main-latest` |
| Container name   | `litellm` |
| Published port   | `4000:4000` |
| Config file      | Host: `./guardrails_specific.yaml` → Container: `/app/config.yaml` |
| Startup command  | `["--config", "/app/config.yaml"]` |
| Environment      | Loaded from `litellm/.env` (`env_file`) |
| Restart policy   | `unless-stopped` |
| Network          | `llm-network` (external) |

The **`litellm-database`** image includes support for persisting proxy state (teams, keys, spend, etc.) to PostgreSQL when `DATABASE_URL` is set.

---

## Keys, secrets, and configuration precedence

### 1. Proxy API key (`master_key`)

Clients calling the LiteLLM HTTP API must authenticate with the **master key** (same idea as an API key for the proxy).

In this repo, the **active** config is `guardrails_specific.yaml`, which includes:

```yaml
general_settings:
  master_key: "sk-vj"
```

- Requests must send this value (e.g. `Authorization: Bearer sk-vj` or the header your client uses for the OpenAI-compatible API).
- **`LITELLM_MASTER_KEY` in `.env`** may differ (e.g. `sk-your-master-key`). For predictable behavior, **keep `general_settings.master_key` in YAML aligned with what clients use**, or rely on LiteLLM’s documented precedence for env vs config (prefer one source of truth to avoid confusion).

### 2. LiteLLM encryption / hashing (`LITELLM_SALT_KEY`)

Set in **`litellm/.env`**:

```env
LITELLM_SALT_KEY=sk-your-salt-key
```

Used for internal cryptographic operations in the database-backed proxy. Use a long random secret in production; do not reuse the master key as the salt.

### 3. Database connection (`DATABASE_URL`)

Set in **`litellm/.env`**. Must point at the **Postgres service hostname** as seen from the LiteLLM container (the Docker network DNS name):

```env
DATABASE_URL=postgresql://llmproxy:your-strong-password@litellm_db:5432/litellm
```

- **User / password / database** must match `POSTGRES_USER`, `POSTGRES_PASSWORD`, and `POSTGRES_DB` in `postgres/docker-compose.yml`.
- **Host** must be **`litellm_db`** (container name), not `localhost`, when LiteLLM runs inside Docker.

### 4. LiteLLM Admin UI credentials

From **`litellm/.env`** (example placeholders):

```env
UI_USERNAME=your-admin-user
UI_PASSWORD=your-admin-password
```

Used for the web UI on the proxy port (typically `http://localhost:4000/ui` when available).

### 5. Upstream LLM provider keys

Provider keys (e.g. Groq, NVIDIA NIM, OpenAI) are referenced from **`guardrails_specific.yaml`** via `os.environ/VARIABLE_NAME` and must be present in **`litellm/.env`** (e.g. `GROQ_API_KEY`, `NVIDIA_NIM_API_KEY`). Without them, models that depend on those variables will fail at runtime.

### Summary table

| Purpose              | Where it is set |
|----------------------|-----------------|
| Client → Proxy auth  | `general_settings.master_key` in `guardrails_specific.yaml` (and optionally `LITELLM_MASTER_KEY`) |
| Proxy DB encryption  | `LITELLM_SALT_KEY` in `.env` |
| Proxy → Postgres     | `DATABASE_URL` in `.env` |
| Admin UI login       | `UI_USERNAME` / `UI_PASSWORD` in `.env` |
| Groq / NIM / etc.    | Env vars in `.env`, referenced in YAML |

---

## Bring-up procedure

1. **Create the external network** (once):

   ```bash
   docker network create llm-network
   ```

2. **Start PostgreSQL** (from repo root or `postgres/`):

   ```bash
   cd postgres
   docker compose up -d
   ```

   Verify:

   ```bash
   docker ps --filter name=litellm_db
   ```

3. **Start LiteLLM** (after Postgres is healthy):

   ```bash
   cd ../litellm
   docker compose up -d
   ```

   Verify:

   ```bash
   docker ps --filter name=litellm
   ```

4. **Restart after config changes**

   - **YAML:** Edit `guardrails_specific.yaml`, then:

     ```bash
     cd litellm
     docker compose restart litellm
     ```

   - **`.env`:** Edit `.env`, then `docker compose up -d` (or `restart`) so the container picks up new variables.

---

## How to access PostgreSQL

### From the Docker host (same machine as Docker)

Connection parameters:

| Field    | Value |
|----------|--------|
| Host     | `127.0.0.1` or `localhost` |
| Port     | `5432` |
| Database | `litellm` |
| User     | `llmproxy` |
| Password | Same as `POSTGRES_PASSWORD` in `postgres/docker-compose.yml` |

**psql** (if installed):

```bash
psql "postgresql://llmproxy:your-strong-password@127.0.0.1:5432/litellm"
```

**GUI tools** (DBeaver, pgAdmin, etc.): use the same host/port/db/user/password.

### From another container on `llm-network`

Use host **`litellm_db`**, port **`5432`**, same database name and credentials.

### From LiteLLM container

LiteLLM uses `DATABASE_URL` with host `litellm_db`; no change needed if both services share `llm-network`.

---

## How to access LiteLLM

### Base URL (from host)

| Item        | Value |
|------------|--------|
| Base URL   | `http://localhost:4000` |
| Master key | Value of `general_settings.master_key` in `guardrails_specific.yaml` (e.g. `sk-vj`) |

### Health / readiness

```bash
curl -s http://localhost:4000/health/liveliness
```

(Exact paths can vary slightly by LiteLLM version; `/health` may also exist.)

### OpenAI-compatible chat completion

Replace `sk-vj` with your configured `master_key`:

```bash
curl http://localhost:4000/v1/chat/completions ^
  -H "Content-Type: application/json" ^
  -H "Authorization: Bearer sk-vj" ^
  -d "{\"model\": \"your-model-name-from-config\", \"messages\": [{\"role\": \"user\", \"content\": \"Hello\"}]}"
```

On PowerShell, use `curl.exe` or escape quotes appropriately; alternatively use **Python** with the OpenAI SDK pointing `base_url` to `http://localhost:4000/v1` and `api_key` to the master key.

### Admin UI

Open a browser:

```text
http://localhost:4000/ui
```

Log in with `UI_USERNAME` and `UI_PASSWORD` from `litellm/.env`.

### From another machine on the network

By default the port is bound to all interfaces on the host (`0.0.0.0:4000` implied by `4000:4000`). Use `http://<host-ip>:4000`. **Firewall and TLS** are your responsibility; do not expose the proxy publicly without authentication and HTTPS.

---

## Troubleshooting

| Issue | What to check |
|-------|----------------|
| `network llm-network declared as external but could not be found` | Run `docker network create llm-network` |
| LiteLLM cannot connect to DB | Both containers on `llm-network`; `DATABASE_URL` uses host `litellm_db`; password matches Postgres |
| `401` / auth errors on API | Client uses the same key as `general_settings.master_key` |
| Model errors | Provider API keys in `.env` and model names in YAML match what the provider expects |
| Config changes ignored | Confirm `docker-compose.yml` still mounts `guardrails_specific.yaml` → `/app/config.yaml` and restart the container |

---

## Security notes

1. **Do not commit real secrets.** Keep `.env` out of version control or use a secrets manager.
2. **Rotate** `master_key`, database password, `LITELLM_SALT_KEY`, and provider keys if they were ever exposed.
3. **Production:** use strong unique passwords, restrict who can reach ports `4000` and `5432`, and terminate TLS at a reverse proxy.
4. The placeholder `master_key` value in this doc is for illustration; generate your own for production.

---

## Related files

- [`postgres/docker-compose.yml`](../postgres/docker-compose.yml)
- [`litellm/docker-compose.yml`](../litellm/docker-compose.yml)
- [`litellm/guardrails_specific.yaml`](../litellm/guardrails_specific.yaml)
- [`litellm/.env`](../litellm/.env) (create locally; use `.env.example` if you add one)

For upstream LiteLLM behavior (endpoints, env vars, UI), see the official LiteLLM documentation: [https://docs.litellm.ai/](https://docs.litellm.ai/).
