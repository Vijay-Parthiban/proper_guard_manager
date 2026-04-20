# Guardrails Manager — Purpose and How It Works

This document explains **why** the Guardrails Manager exists and **how** the system behaves end to end. It avoids implementation details such as repository layout and source code.

---

## Purpose

**Guardrails Manager** is a **control plane and runtime helper** for organizations that need to **define, version, publish, and enforce** safety and policy checks around Large Language Model (LLM) usage. It sits beside your own applications and inference stack: you keep your models behind a **LiteLLM-compatible proxy**, and this product focuses on **profiles** (what to enforce), **validation APIs** (checking text at different lifecycle stages), and **operator workflows** (editing configuration in a web UI, publishing, and optional evaluation jobs).

The high-level goal is to make **guardrail policy** a first-class, reviewable artifact—similar in spirit to infrastructure-as-code—while still allowing **fast HTTP validation** that production systems can call with a stable contract.

---

## Architectural split

The system is intentionally split into two planes:

1. **Control plane (human-facing)**
  Operators use a web application to create and edit **profiles**, choose **models** exposed by the LiteLLM proxy, publish changes, and inspect health and evaluation results. This is where policy is authored and where non-technical stakeholders can reason about what is enabled.
2. **Runtime plane (machine-facing)**
  Client systems send content to **validation endpoints** using a **published profile** and a **bearer token** issued at publish time. The server runs configured checks and returns a structured result: whether the content is allowed, what action to take, any violations, scores, and an **execution trace** explaining what ran and what was skipped.

Persistent state (profiles, versions, tokens, evaluation artifacts) lives in a **relational database**. The API server exposes HTTP routes for profiles, validation, evaluation, and health. A separate **LiteLLM Proxy** is assumed for **all chat-completions traffic** tied to models referenced in profiles (main model, judge model, and paths that call into LLM-backed validators or evaluation).

---

## Core concept: the profile

A **profile** is the unit of configuration. It captures:

- **Policy intent** — which categories of checks apply (for example, Guardrails AI validators and Protect AI LLM Guard scanners), thresholds, fail behavior, and whether to stop at the first failure (**short-circuit**) or collect more signal.
- **Model selection** — logical slots such as a **main** model, optional **judge** model, and an optional slot reserved for LLM-guard-related model usage, all resolved through the LiteLLM proxy using ids the proxy advertises.
- **Endpoint framework** — optional **per-route** subsets so different HTTP validation routes can run different combinations of validators and scanners without maintaining wholly separate profiles.

Profiles move through a simple lifecycle: typically **draft** while being edited, then **published** when operators are ready to serve traffic. Publishing issues a **secret endpoint token** used to authorize calls to validation APIs, so runtime clients do not rely on the same credentials as the control plane.

Each publish bumps an immutable **version** so you can reason about what configuration was active when a request was validated.

---

## What gets enforced: two major frameworks

The product integrates two complementary families of checks. They can be enabled independently or combined inside a single profile.

### Guardrails AI (validators)

This path runs **validators** that are wired to the Guardrails ecosystem (including hub-style validators where configured). Conceptually, validators can target **input-like** text (user prompts, chunks, context) or **output-like** text (model replies), depending on the validation route and the endpoint framework selection. Some validators may invoke an LLM via the LiteLLM proxy when their design requires a model call (for example, classification or generation steps defined by the validator).

Failures can be modeled as blocks, with optional sanitization when a validator supports transforming text instead of only rejecting it.

### LLM Guard (Protect AI scanners)

This path uses the **LLM Guard** library’s **input** and **output** scanners. **Input** scanners consume a single prompt-like string (or derived text) through the library’s **prompt scan** API. **Output** scanners consume both a **prompt** (and optionally extra context such as retrieved sources, depending on configuration) and the **model output** through the **output scan** API.

Scanners range from lightweight rules (token limits, regex, substring bans) to heavier machine-learning models that may download weights or use local caches. The runtime configures environment behavior so caches and tokenization remain stable across environments (including Windows), reducing spurious failures when models or encodings initialize.

Where scanners need shared state (for example, anonymization paired with deanonymization across stages), the pipeline can reuse a **vault** or shared context so behavior matches the upstream library’s expectations.

---

## Validation model: stages and HTTP routes

Validation is **not** a single opaque “check everything” call. Instead, the API exposes **multiple routes** aligned with common LLM application stages, for example:

- **User input** — validate raw user text before it reaches a model.
- **Retrieval** — validate text per **chunk** (for example, retrieved passages) with optional short-circuiting when a chunk fails.
- **Context** — validate assembled **context** that will be passed to a model.
- **Output** — validate the **model’s reply**, optionally including the user query and retrieved context in the check, depending on policy.
- **Document ingestion** — validate **uploaded documents** represented as base64: first **format and safety of the payload** (for example, extension, MIME, size, light content sniffing), then optional **LLM Guard** on text derived from the bytes so the same policy family can apply to ingested files.
- **Ingestion chunk** — treat chunks like retrieval for policy purposes.
- **Full** — orchestrate a **sequence** of stages (input, retrieval, context, output) in one request for end-to-end testing or gateways that want a single round trip.

Each route can be **disabled per profile** via the endpoint framework, returning a forbidden response when a client attempts to use a disabled route.

Responses are designed for **automation and auditing**: they include identifiers for the profile and version, a stage label, timing, a human-readable summary, and a list of **execution checks** (layers such as Guardrails AI versus LLM Guard, per-step outcomes, and skip reasons when something was not run).

---

## Evaluation (offline / batch)

Beyond online validation, the system supports **evaluation jobs** tied to a **published** profile. Operators can start runs that consume datasets or splits and produce **reports** stored for later inspection. This supports measuring how a profile behaves over many examples without hammering the interactive validation endpoints for bulk work.

Evaluation assumes the same model and policy context as the profile and runs work **asynchronously** so long jobs do not block interactive API calls.

---

## LiteLLM proxy: the single door to models

All **chat completion** traffic for configured models and for components that need an LLM is expected to go through a **LiteLLM Proxy** (or compatible OpenAI-style gateway). The application reads proxy configuration from the environment: base URL and a **master key** that must match the proxy’s own configuration.

The control plane can list models from the proxy for pickers in the UI, often **filtering** to a subset of provider prefixes the deployment cares about (for example, specific cloud inference routes), with optional extension via configuration when the proxy returns friendly aliases instead of canonical ids.

This design keeps **API keys to upstream providers** inside the proxy layer while the Guardrails Manager only needs to trust the proxy and the model ids it exposes.

---

## Frontend’s role

The web client is the **operator console**: browse and edit profiles, tune validators and scanners with forms that mirror upstream parameters, configure **per-endpoint** subsets, select models, publish, and use **test harnesses** that call validation routes against the running API. It does not replace your production services; it configures and exercises the policy layer they will call.

---

## Security and operations (conceptual)

- **Published profiles** are intended to be called with a **bearer token** scoped to that profile, separate from database or admin access.
- **Health and readiness** endpoints allow orchestrators to verify database and proxy connectivity before sending user traffic.
- **CORS** and public URLs are configurable so the UI and API can be deployed behind reverse proxies or on different hosts.

---

## How the pieces fit together (narrative flow)

1. An operator defines a **profile** with Guardrails AI settings, LLM Guard scanner lists, model ids, and optional endpoint framework overrides.
2. They **publish** the profile, receiving a **token** and a new **version**.
3. A production service (or the built-in tester) sends user or system content to the appropriate **validation route** with **profile id** and **Authorization**.
4. The server **narrows** configuration for that route, **builds** validator and scanner instances, and runs them in pipeline order, respecting short-circuit and skip rules.
5. The client receives **allowed** or **blocked**, violations, scores, and a **trace** suitable for logs, UIs, or policy audits.
6. Optionally, **evaluation** jobs measure profile quality offline; reports persist for review.

---

## Relationship to upstream projects

Behavior of individual scanners and validators is defined by their **upstream libraries and documentation** (for example, Protect AI LLM Guard for scanner constructors and scan semantics, and the Guardrails ecosystem for validators). Guardrails Manager **orchestrates** those components, **persists** policy, and **exposes** them through a consistent HTTP and UI experience—it does not redefine the mathematical or model behavior inside each check.

---

## Summary

**Guardrails Manager** exists to turn LLM safety and compliance rules into **versioned, publishable profiles** and **callable validation APIs**, integrated with **LiteLLM** for all model access and with **Guardrails AI** plus **LLM Guard** for enforcement. The web UI supports authoring and testing; the backend runs the pipeline and optional evaluations; the database holds policy history and artifacts—so teams can **operate** guardrails with the same rigor as they operate models and applications.