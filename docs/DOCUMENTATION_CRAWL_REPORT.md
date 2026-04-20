# Guardrails AI & LLM Guard documentation crawl (Crawl4AI)

## How this was produced

- **Crawl4AI Python library** (`AsyncWebCrawler`) via the batch script below (no MCP).
- **Batch script:** `scripts/crawl_guardrails_and_llmguard_docs.py` — fetches each URL and writes **markdown** under `docs/_crawled/` plus `docs/_crawled/INDEX.txt` (URL list and counts).
- **Last run:** 49 URLs, **49 succeeded**, **0 failures** (see `INDEX.txt`).

To re-run locally:

- Set UTF-8 for the process (`PYTHONUTF8=1`, `PYTHONIOENCODING=utf-8` on Windows).
- Invoke the script with a Python environment that has **crawl4ai** installed.

`docs/_crawled/` is listed in `.gitignore` by default so large snapshots do not land in git; delete that ignore rule if you want to commit snapshots.

## Full doc index (Guardrails AI)

The live docs recommend a machine-readable index at `https://snowglobe.so/docs/llms.txt` for discovering **all** pages. That endpoint **timed out** from this environment (network or TLS), so the crawl used a **curated subset** of common top-level pages:

- Introduction and concepts: docs root, **guards**, **validators**
- How-to: **installation**, **Jupyter**, **Docker hosting**
- Integrations: **LangChain**, **LlamaIndex**, **OpenAI**
- **Guardrails Hub** (validator catalog landing)

For exhaustive coverage, fetch `llms.txt` when your network allows and merge those URLs into the script’s list.

## LLM Guard (Protect AI) — pages covered

Aligned with the **supported scanners** list on the upstream GitHub README and the published MkDocs site:

- **Site root**, **API overview** (separate deployment model: FastAPI proxy, env vars, observability), **changelog**
- **Every linked input scanner page** under `input_scanners/` (including Anonymize, BanCode, BanCompetitors, BanSubstrings, BanTopics, Code, Gibberish, InvisibleText, Language, PromptInjection, Regex, Secrets, Sentiment, TokenLimit, Toxicity)
- **Every linked output scanner page** under `output_scanners/` (including BanCode, BanCompetitors, BanSubstrings, BanTopics, Bias, Code, Deanonymize, FactualConsistency, Gibberish, JSON, Language, LanguageSame, MaliciousURLs, NoRefusal, ReadingTime, Regex, Relevance, Sensitive, Sentiment, Toxicity, URLReachability)

**Note:** The Python package may expose an extra output scanner (for example a “light” refusal variant) that does not always have a **separate** documentation URL on the static site; rely on the package and the consolidated README for the exact class list.

## Substance (what the docs say, in brief)

### Guardrails AI

- Framework for **input/output guards**, **validators** from **Guardrails Hub**, and **structured outputs** from LLMs.
- Hub validators compose into guards; integrations cover common orchestration stacks.
- Docker and hosting guides describe operating validators as a service in containers.

### LLM Guard

- **Input** path: scanners run on **prompt-like** text (library `scan_prompt` in code).
- **Output** path: scanners run on **prompt + model output** (library `scan_output` in code).
- Each scanner page describes **threat model**, **models** used (often Hugging Face), **constructor-style parameters**, **benchmarks**, and sometimes ONNX variants.
- The **API overview** page documents the **standalone LLM Guard HTTP service** (YAML config, timeouts, caching, metrics) — related in theme but **not identical** to embedding scanners inside another FastAPI app (as this project does).

## Files to read

- Per-URL markdown: `docs/_crawled/*.md` (filenames derived from URLs).
- URL manifest: `docs/_crawled/INDEX.txt`.
