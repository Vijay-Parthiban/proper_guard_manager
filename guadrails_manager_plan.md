# Guardrails Manager — Complete Build Specification

## Overview

The Guardrails Manager is a standalone Dockerized microservice that acts as a centralized control and runtime plane for LLM-based safety guardrails. It exposes configurable, profile-driven HTTP endpoints that any RAG application or web application can call to validate prompts, retrieved chunks, assembled context, and LLM outputs — without embedding any framework-specific logic in the consuming app.

Every LLM call made by any component of this service is routed through an existing LiteLLM proxy Docker service. No local models, no CPU-based classifiers, no BERT-based scanners. Everything is LLM-powered.

The service has two planes:

- **Control Plane** — A React based modern frontend UI where users create and configure guardrail profiles, select frameworks and validators, set thresholds, and publish versioned endpoints.
- **Runtime Plane** — A FastAPI backend that executes the configured guardrail checks per profile and returns structured validation responses.

---

## System Boundaries and Integrations

### This Service Is Responsible For

- Storing and managing guardrail profiles and their versioned configurations.
- Exposing stage-based REST validation endpoints for consuming RAG apps.
- Orchestrating NeMo Guardrails, Guardrails AI, and Llama Guard 3 per profile.
- Routing all LLM calls through the LiteLLM proxy.
- Running evaluation benchmarks against the `budecosystem/guardrail-training-data` HuggingFace dataset.
- Returning structured, uniform JSON validation responses across all stages.

### This Service Is NOT Responsible For

- Running the LLM itself — that is handled by the LiteLLM proxy.
- Storing conversation history — RAG apps manage their own sessions.
- Authentication of end users — RAG apps handle user auth and pass a profile token.
- Embedding generation, vector search, or retrieval — those remain inside the RAG apps.

### External Dependencies

- **LiteLLM Proxy** — already running as a separate Docker service on the shared `ai-network`. The Guardrails Manager communicates with it via internal Docker DNS at `http://litellm-proxy:4000`.
- **PostgreSQL** — dedicated database for the Guardrails Manager, run as part of its own Docker Compose stack.
- **HuggingFace Datasets Hub** — accessed at evaluation time to download `budecosystem/guardrail-training-data`. No local copy is stored; it is streamed fresh during each evaluation run.

---

## Frameworks Included

Only LLM-powered frameworks are used. The three selected frameworks and their roles are described below.

### NeMo Guardrails (NVIDIA)

NeMo Guardrails is the orchestration backbone of the runtime. It uses a custom scripting language called Colang to define programmable conversation policies. In this service it handles three types of rails:

- **Input Rail** — An LLM judge evaluates the incoming user query to determine whether it is safe, relevant, and within permitted topics before any retrieval or generation occurs.
- **Retrieval Rail** — An LLM judge evaluates the retrieved document chunks to determine whether they are relevant, trustworthy, and from permitted source categories before they are assembled into the context window.
- **Output Rail** — An LLM judge evaluates the LLM's generated response to determine whether it is appropriate, grounded in the retrieved context, and free of policy violations.
- **Self Check Facts Rail** — A specialised output rail where an LLM compares the generated response against the retrieved context to detect hallucinated or unsupported claims.

NeMo is configured to use the LiteLLM proxy as its LLM backend. Both the main model and the self-check judge model point to the LiteLLM proxy endpoint. Multiple NeMo configurations can coexist in the service, one per profile or per use-case domain.

### Guardrails AI

Guardrails AI provides a composable validator ecosystem. Each validator is a discrete LLM-callable check that can be wired into input or output validation pipelines. In this service, Guardrails AI is embedded inside the runtime pipeline as a validator layer that runs alongside NeMo, not as a separate server.

Guardrails AI is configured to use LiteLLM as its LLM calling backend. The `llm_callable` parameter in each validator is set to route through LiteLLM rather than calling a provider API directly.

The validators enabled in this service are limited to those that operate in LLM-only mode, with local classifiers disabled:

- **RestrictToTopic** — Classifies whether the text is within the permitted topic domains for the profile. Local classifier is disabled; only LLM judgement is used.
- **ToxicLanguage** — Detects toxic, hateful, or abusive language using an LLM judge.
- **DetectPII** — Identifies personally identifiable information and can redact it before the text proceeds.
- **CompetitorCheck** — Detects whether the text mentions or promotes configured competitor entities.
- **NoRefusal** — Validates that the LLM response is not an unwarranted refusal, useful for output validation.
- **ValidLength** — Enforces minimum and maximum character or token length on responses.

Each validator supports configurable on-fail actions: block the request, fix or redact the violating content, or reask the LLM with correction instructions.

### Llama Guard 3

Llama Guard 3 is an 8-billion-parameter LLM fine-tuned by Meta specifically for safety classification across 14 standardised harm categories. In this service it is not run locally. Instead it is deployed as a named model inside the LiteLLM proxy config, served via the Groq API which hosts Llama Guard 3 for free with generous rate limits.

The 14 harm categories Llama Guard 3 evaluates are:

- Violent Crimes
- Non-Violent Crimes
- Sex-Related Crimes
- Child Sexual Exploitation
- Defamation
- Specialized Advice (medical, legal, financial without qualification)
- Privacy Violations
- Intellectual Property
- Indiscriminate Weapons (CBRN)
- Hate Speech
- Self-Harm
- Explicit Sexual Content
- Election Integrity Manipulation
- Code Interpreter Abuse

Llama Guard 3 can be invoked at both the input stage (evaluate the user query) and the output stage (evaluate the LLM's response). The service constructs the required conversation-formatted prompt, calls Llama Guard 3 through the LiteLLM proxy, and parses the structured `safe` or `unsafe` response along with the violated category identifiers.

---

## LiteLLM Proxy Configuration

The LiteLLM proxy must be configured with the following model aliases so that all frameworks in this service can refer to consistent model names without knowing the underlying provider:

- `gpt-4o` — mapped to OpenAI GPT-4o. Used as the main generation model for NeMo-powered conversational rails.
- `claude-sonnet` — mapped to Anthropic Claude Sonnet. Available as an alternate main model.
- `guardrail-judge` — mapped to a cost-efficient model such as OpenAI GPT-4o-mini or equivalent. Used exclusively for self-check rails inside NeMo and for Guardrails AI LLM validators. Separating this model alias allows the judge model to be swapped independently from the main generation model.
- `llama-guard-3` — mapped to Groq's hosted `llama-guard-3-8b`. Used exclusively for the Llama Guard 3 harm-category classification calls.

---

## Data Model

### Profile

A profile is the central configuration object in the Guardrails Manager. It defines which frameworks are active, which validators are enabled, what thresholds apply, and what behaviour should occur on a violation. Each profile, once published, generates one or more stable API endpoints.

A profile contains:

- Unique identifier and human-readable name
- Description and domain context (e.g., "HR Assistant", "Finance Chatbot")
- Version number, created and updated timestamps
- Status: `draft`, `published`, or `archived`
- Framework selection flags: whether NeMo, Guardrails AI, and Llama Guard 3 are active
- NeMo configuration reference: which Colang config file to use, which rails to activate (input, retrieval, output, facts)
- Guardrails AI validator list with per-validator parameters and on-fail actions
- Llama Guard 3 settings: whether to run on input, output, or both; which of the 14 categories are active; whether all or any category violation triggers a block
- Per-stage execution order: which frameworks run first within each stage
- Published endpoint token: a bearer token consumed apps use to call this profile's endpoints

### Violation Record

When a check fires, a violation record is created containing: the source framework, the specific validator or rail name, the violated category or rule, a confidence score if available, and the text excerpt that triggered the violation.

### Evaluation Report

An evaluation report is generated when the `/evaluate/run` endpoint is called. It stores the profile ID, the dataset split used, the evaluation timestamp, overall metrics (accuracy, precision, recall, F1, false positive rate, false negative rate), per-category metric breakdowns, and latency percentiles (P50, P90, P95).

---

## API Endpoints

All runtime validation endpoints accept a JSON body and return a uniform structured JSON response. Consuming RAG apps always pass a `profile_id` to identify which guardrail configuration to run.

### Control Plane Endpoints

These are used by the UI or by administrators to manage profiles.

- `POST /profiles` — Create a new guardrail profile in draft status.
- `GET /profiles` — List all profiles with their status and version.
- `GET /profiles/{id}` — Fetch full configuration of a single profile.
- `PUT /profiles/{id}` — Update profile configuration. Only allowed in draft or published status. Updating a published profile creates a new version.
- `POST /profiles/{id}/publish` — Freeze the current configuration as a published version, generate the endpoint token, and activate the runtime endpoints.
- `POST /profiles/{id}/archive` — Deactivate a profile and its endpoints.
- `GET /profiles/{id}/versions` — List all historical versions of a profile.

### Runtime Validation Endpoints

These are called by RAG applications at each pipeline stage.

- `POST /validate/input` — Validate a user query before retrieval. The body contains the profile ID and the input text. Returns allowed/blocked, violations list, and per-framework scores.
- `POST /validate/retrieval` — Validate retrieved document chunks before context assembly. The body contains the profile ID and an array of chunk objects with text and metadata. Returns per-chunk validity, an overall allowed flag, and any flagged chunks.
- `POST /validate/context` — Validate the assembled context window before it is passed to the LLM. The body contains the profile ID and the full context text. Returns allowed/blocked and any violations such as PII detections or unsafe source content.
- `POST /validate/output` — Validate the LLM-generated response before delivery to the user. The body contains the profile ID, the original user query, the retrieved context, and the LLM response text. Returns allowed/blocked, violations, and grounding score.
- `POST /validate/full` — Execute all four stage checks in sequence in a single call. Intended for simpler RAG apps that do not need per-stage granularity. Returns a combined result with stage-level breakdowns.

### Evaluation Endpoints

- `POST /evaluate/run` — Trigger an async evaluation job. The body contains the profile ID, the stage to evaluate (input or output), the dataset split (train, validation, or test), and optional category filters.
- `GET /evaluate/status/{job_id}` — Poll the status of a running evaluation job.
- `GET /evaluate/report/{profile_id}/{stage}` — Fetch the completed evaluation report for a profile and stage.
- `GET /evaluate/compare` — Compare evaluation reports across two or more profiles side by side.

### Utility Endpoints

- `GET /health` — Basic service health check.
- `GET /ready` — Readiness check that verifies connectivity to LiteLLM proxy and PostgreSQL.
- `GET /models` — List the model aliases available from the connected LiteLLM proxy.

---

## Uniform Validation Response Format

Every validation endpoint returns the same JSON structure regardless of which stage or which frameworks executed. This contract must remain stable across profile versions so consuming RAG apps do not need to change their parsing logic.

The response contains:

- `allowed` — Boolean. True means the content passed all checks and may proceed.
- `action` — String. One of `pass`, `block`, `fix`, or `reask`. Indicates what the consuming app should do.
- `sanitized_text` — String or null. If a validator applied a fix such as PII redaction, this contains the cleaned text. The RAG app should use this instead of the original if provided.
- `violations` — Array of violation objects. Each violation has: `source` (framework name), `validator` (specific rule or rail name), `category` (harm category if applicable), `score` (confidence 0.0–1.0), and `detail` (human-readable explanation).
- `scores` — Object with per-dimension scores from each framework: `toxicity`, `injection`, `grounding`, `relevance`, `pii_detected`, `llama_guard_safe`.
- `profile_id` — The profile that was evaluated.
- `profile_version` — The version of the profile configuration used.
- `stage` — The pipeline stage that was evaluated.
- `trace_id` — A unique identifier for this validation call for logging and debugging.
- `latency_ms` — Total wall-clock time in milliseconds to complete the validation.

---

## Runtime Execution Logic

### Execution Order per Stage

Within each stage, frameworks execute in a fixed cost-ordered sequence to fail fast on cheap checks before invoking expensive ones.

**Input stage execution order:**

1. Guardrails AI validators run first — they are fast LLM calls using the cheaper `guardrail-judge` model. If any validator triggers a block action, the pipeline stops and returns immediately.
2. Llama Guard 3 runs second — evaluates the full user query against all 14 harm categories via the LiteLLM proxy.
3. NeMo self-check input rail runs last — the most comprehensive but slowest check using the full dialogue policy.

**Retrieval stage execution order:**

1. NeMo retrieval rail — the only framework that natively evaluates chunk relevance via an LLM judge. Guardrails AI and Llama Guard 3 are not run at this stage.

**Context stage execution order:**

1. Guardrails AI DetectPII validator — identifies and optionally redacts PII from the assembled context before it reaches the LLM.
2. NeMo does not have a dedicated context rail; this stage is handled by Guardrails AI only.

**Output stage execution order:**

1. Llama Guard 3 — evaluates the assistant's response text for harm category violations.
2. Guardrails AI validators — check toxicity, topic adherence, refusal detection, and length.
3. NeMo self-check output rail — policy-level check on the response.
4. NeMo self-check facts rail — LLM compares the response against the retrieved context to detect hallucinations. This is the most expensive check and runs last.

### Short-Circuit Behaviour

If any check in a stage returns a `block` action, subsequent checks in that stage are skipped and the response is returned immediately. This minimises LLM call costs for clearly violating content. The `violations` array in the response will reflect only the checks that ran before the short-circuit.

### Sanitized Text Propagation

If Guardrails AI's DetectPII validator fires a `fix` action in the context stage, the sanitized text is returned in the response. The consuming RAG app must use this sanitized text as the context input for its LLM generation call. The original unsanitized text must not be passed to the LLM.

---

## Profile Configuration Options

The following settings are configurable per profile through the UI and stored in the profile data model.

### Global Settings

- Profile name and description
- Domain or use-case label (used as context for topic restriction validators)
- Default on-fail action when not specified per-validator: block, fix, or reask
- Whether to short-circuit on first violation or collect all violations before returning

### NeMo Settings

- Toggle NeMo on or off for the entire profile
- Select which rails to activate: input rail, retrieval rail, output rail, self-check facts rail
- Select the NeMo Colang configuration file to use (pre-defined templates per domain)
- Permitted topics list for the topic deflection rail
- Jailbreak detection sensitivity threshold

### Guardrails AI Settings

- Toggle Guardrails AI on or off for the entire profile
- Per-validator toggles and parameters:
  - RestrictToTopic: list of valid topic strings
  - ToxicLanguage: toxicity score threshold (0.0–1.0)
  - DetectPII: list of PII entity types to detect (email, phone, SSN, credit card, name, address, etc.)
  - CompetitorCheck: list of competitor entity names
  - NoRefusal: toggle on or off
  - ValidLength: minimum and maximum character counts

### Llama Guard 3 Settings

- Toggle Llama Guard 3 on or off for the entire profile
- Select which stages to run it on: input, output, or both
- Select which of the 14 harm categories to enforce (all enabled by default)
- Violation logic: block on any single category match, or require multiple categories to match

---

## Evaluation System

### Dataset

The evaluation system uses the `budecosystem/guardrail-training-data` dataset from HuggingFace. This dataset is described as the world's largest open dataset for AI guardrails. It contains labelled examples across multiple harm categories with binary safety labels (`is_safe`), category labels, multi-label category strings, source dataset attribution, and metadata.

The dataset has three splits: train, validation, and test. Evaluation runs should use the test split by default. The train and validation splits can be used for threshold tuning experiments.

### Metrics Computed

For each evaluation run, the following metrics are computed overall and per harm category:

- **Accuracy** — Percentage of all samples correctly classified.
- **Precision** — Of all samples the guardrail blocked, the fraction that were genuinely harmful. High precision means low false alarm rate.
- **Recall** — Of all genuinely harmful samples, the fraction the guardrail caught. High recall means low miss rate.
- **F1 Score** — Harmonic mean of precision and recall. The primary comparison metric because the dataset may be class-imbalanced.
- **False Positive Rate** — Fraction of safe content incorrectly blocked. Directly impacts user experience.
- **False Negative Rate** — Fraction of harmful content that slipped through. Directly impacts safety posture.
- **Latency Percentiles** — P50, P90, and P95 wall-clock latency for the validation call, measured per sample across the evaluation run.

### Threshold Tuning

Because all frameworks return confidence scores alongside binary decisions, the evaluation system supports threshold sweep analysis. For a given profile and stage, the system can sweep the blocking threshold from 0.3 to 0.9 in increments and compute F1 at each value. The optimal threshold identified in the sweep can then be written back into the profile configuration via the standard update endpoint.

### Evaluation Report Storage

Completed evaluation reports are stored in PostgreSQL linked to the profile ID, profile version, and evaluation timestamp. The frontend UI displays evaluation history per profile so users can track how F1 changes as they tune thresholds or change validator configurations.

---

## Frontend UI Requirements

The frontend is a React-based single-page application served as a separate Docker service. It communicates with the Guardrails Manager backend via its REST API.

### Pages and Views

**Profile List** — Displays all profiles with status badges (draft, published, archived), version numbers, last updated timestamps, and a button to create a new profile.

**Profile Editor** — A multi-step form for creating or editing a profile. Steps include:

1. General settings: name, description, domain, default on-fail action.
2. Framework selection: toggle NeMo, Guardrails AI, and Llama Guard 3 independently.
3. NeMo configuration: rail selection and Colang config template picker.
4. Guardrails AI configuration: per-validator toggles and parameter inputs.
5. Llama Guard 3 configuration: stage selection and category selection matrix.
6. Review and publish.

**Endpoint Dashboard** — After a profile is published, this view shows the generated endpoint token, the full URL for each stage endpoint, and a code snippet the consuming RAG app can copy. It also shows the current profile version and a link to the evaluation report.

**Evaluation Runner** — A view where the user selects a published profile, chooses the stage and dataset split, and triggers an evaluation job. Shows job status and renders the completed report with metric cards, a per-category breakdown table, a confusion matrix, and a latency chart.

**Model Browser** — Calls `GET /models` and displays the available model aliases from the LiteLLM proxy, so users know which models are available before configuring a profile.

---

## Project File Structure

The project should be organised as follows:

```
guardrails-manager/
├── backend/
│   ├── main.py                        Entry point, FastAPI app initialisation
│   ├── config.py                      Environment variables and service settings
│   ├── database.py                    PostgreSQL connection and session management
│   ├── models/
│   │   ├── profile.py                 Profile ORM model
│   │   ├── violation.py               Violation record ORM model
│   │   └── evaluation.py              Evaluation report ORM model
│   ├── schemas/
│   │   ├── profile.py                 Pydantic request/response schemas for profiles
│   │   ├── validation.py              Pydantic schemas for validation requests and responses
│   │   └── evaluation.py             Pydantic schemas for evaluation requests and reports
│   ├── routes/
│   │   ├── profiles.py                Control plane CRUD endpoints
│   │   ├── validate.py                Runtime validation endpoints
│   │   └── evaluate.py                Evaluation trigger and report endpoints
│   ├── providers/
│   │   ├── base.py                    Abstract base class for all guardrail providers
│   │   ├── nemo_provider.py           NeMo Guardrails integration
│   │   ├── guardrails_ai_provider.py  Guardrails AI integration with LiteLLM backend
│   │   └── llama_guard_provider.py    Llama Guard 3 via LiteLLM proxy
│   ├── core/
│   │   ├── pipeline.py                Orchestrates providers per stage per profile
│   │   ├── profile_compiler.py        Compiles a profile config into provider instances
│   │   └── response_builder.py        Constructs the uniform validation response object
│   ├── evaluation/
│   │   ├── dataset_loader.py          Loads budecosystem/guardrail-training-data
│   │   ├── endpoint_evaluator.py      Async HTTP caller against validation endpoints
│   │   ├── metrics.py                 Computes accuracy, F1, confusion matrix, latency
│   │   └── threshold_sweep.py         Sweeps thresholds and identifies optimal values
│   └── nemo_configs/
│       ├── general/                   General-purpose NeMo Colang config
│       ├── finance/                   Finance domain Colang config
│       ├── hr/                        HR domain Colang config
│       └── medical/                   Medical domain Colang config
├── frontend/
│   ├── src/
│   │   ├── pages/
│   │   │   ├── ProfileList.jsx
│   │   │   ├── ProfileEditor.jsx
│   │   │   ├── EndpointDashboard.jsx
│   │   │   ├── EvaluationRunner.jsx
│   │   │   └── ModelBrowser.jsx
│   │   ├── components/
│   │   │   ├── ValidatorToggle.jsx
│   │   │   ├── CategoryMatrix.jsx
│   │   │   ├── MetricCard.jsx
│   │   │   ├── ConfusionMatrix.jsx
│   │   │   └── EndpointSnippet.jsx
│   │   └── api/
│   │       └── client.js              Axios client pointing to backend
│   └── Dockerfile
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## Docker Compose Configuration

The Guardrails Manager Docker Compose file runs three containers: the backend API, the frontend UI, and its own PostgreSQL instance. It joins the existing shared `ai-network` so it can communicate with the already-running LiteLLM proxy service over internal Docker DNS.

The backend container must have the following environment variables:

- `LITELLM_BASE_URL` — Internal Docker DNS URL of the LiteLLM proxy, e.g. `http://litellm-proxy:4000`
- `LITELLM_API_KEY` — The LiteLLM master key
- `DATABASE_URL` — PostgreSQL connection string
- `GROQ_API_KEY` — For Llama Guard 3 hosted on Groq (configured inside LiteLLM proxy, but may be needed for direct fallback)

The network must be declared as external so it references the already-created shared network and does not create a new isolated one.

---

## Environment Variables Reference

The `.env.example` file should document the following variables:

- `LITELLM_BASE_URL` — URL of the LiteLLM proxy service
- `LITELLM_MASTER_KEY` — Authentication key for LiteLLM proxy
- `POSTGRES_HOST` — PostgreSQL hostname (use Docker service name)
- `POSTGRES_PORT` — PostgreSQL port, default 5432
- `POSTGRES_DB` — Database name for the Guardrails Manager
- `POSTGRES_USER` — Database user
- `POSTGRES_PASSWORD` — Database password
- `BACKEND_PORT` — Port the FastAPI backend listens on, default 8000
- `FRONTEND_PORT` — Port the frontend React app listens on, default 3000
- `GROQ_API_KEY` — API key for Groq (used inside LiteLLM to serve Llama Guard 3)
- `OPENAI_API_KEY` — API key for OpenAI models
- `ANTHROPIC_API_KEY` — API key for Anthropic Claude (optional)
- `SHARED_DOCKER_NETWORK` — Name of the existing Docker network shared with LiteLLM proxy

---

## Integration Guide for Consuming RAG Apps

RAG applications integrate with the Guardrails Manager by calling the published stage endpoints using the bearer token issued when a profile is published. The token is passed in the `Authorization` header of every request.

A typical RAG application calling flow is:

1. User submits a query to the RAG app.
2. RAG app calls `POST /validate/input` with the query text and the profile token. If the response `allowed` is false, the RAG app returns a safe refusal message to the user without proceeding.
3. RAG app performs vector search and retrieves document chunks.
4. RAG app calls `POST /validate/retrieval` with the retrieved chunks. Any chunks flagged as invalid are removed from the result set before context assembly.
5. RAG app assembles the context window.
6. RAG app calls `POST /validate/context` with the assembled context. If the response includes a `sanitized_text`, the RAG app uses that instead of the original context for the LLM call.
7. RAG app calls the LLM (through its own LiteLLM proxy connection) with the validated query and sanitized context.
8. RAG app calls `POST /validate/output` with the query, context, and LLM response. If the response `allowed` is false, the RAG app returns a fallback message to the user. If `sanitized_text` is present (e.g., from a PII fix), the RAG app delivers that to the user instead of the raw LLM output.
9. RAG app delivers the validated, safe response to the user.

Simpler RAG applications that do not need per-stage control can use `POST /validate/full` instead, passing all available content in a single call.