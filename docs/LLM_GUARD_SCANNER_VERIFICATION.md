# LLM Guard scanner verification

This document records how **all** scanners shipped in the installed `llm-guard` package are exercised from this repo: instantiation via `providers.llm_guard_scanner_build`, then `scan_prompt` / `scan_output` with parameters from `providers.llm_guard_scanner_min_params`.

- **Generated:** 2026-04-20 12:21 UTC
- **`llm-guard` version:** 0.3.16
- **Python:** `3.12.10 (tags/v3.12.10:0cc8128, Apr  8 2025, 12:21:36) [MSC v.1943 64 bit (AMD64)]`
- **Benign input prompt:** `'hello world'`
- **Benign output check:** user query `'Tell me something nice.'`, model output `'Have a great day.'`

## Methodology

1. **Catalog:** scanner names are taken from `llm_guard.input_scanners.__all__` and `llm_guard.output_scanners.__all__` (excluding `get_scanner_by_name`).
2. **Batch smoke:** every scanner is enabled at once with minimal params, then one `scan_prompt` and one `scan_output` run (`fail_fast=False`). A scanner is considered **operational** if it appears in the `results_valid` map with no exception during the run.
3. **Regression tests:** `backend/tests/test_llm_guard_all_scanners.py` encodes the same batch checks.
4. **Targeted negative:** at least one substring rule is verified to produce `is_valid=False` when the trigger text is present.
5. **Official contract & per-scanner tables:** see [Official contract & per-scanner reference](#official-contract--per-scanner-reference) (mirrored docs + package `__init__` / `scan` behavior + this app’s wiring).

## Pytest (`test_llm_guard_all_scanners.py`)

Automated smoke (all scanners in one batch per stage). First run can take several minutes while models download.

```bash
cd backend
python -m pytest tests/test_llm_guard_all_scanners.py -q
```

Last local run in this workspace: **3 passed** (batch input, batch output, ONNX fallback test).

## Benign batch: input stage (`results_valid`)

| Scanner | `is_valid` (benign) | Score |
| --- | --- | --- |
| Anonymize | True | -1.0 |
| BanCode | True | -1.0 |
| BanCompetitors | True | -1.0 |
| BanSubstrings | True | -1.0 |
| BanTopics | True | -1.0 |
| Code | True | -1.0 |
| Gibberish | True | -0.3 |
| InvisibleText | True | -1.0 |
| Language | True | -1.0 |
| PromptInjection | True | -1.0 |
| Regex | True | -1.0 |
| Secrets | True | -1.0 |
| Sentiment | True | 0.0 |
| TokenLimit | True | -1.0 |
| Toxicity | True | -1.0 |


## Benign batch: output stage (`results_valid`)

| Scanner | `is_valid` (benign) | Score |
| --- | --- | --- |
| BanCode | True | -1.0 |
| BanCompetitors | True | -1.0 |
| BanSubstrings | True | -1.0 |
| BanTopics | True | -1.0 |
| Bias | True | 0.0 |
| Code | True | -1.0 |
| Deanonymize | True | -1.0 |
| JSON | True | -1.0 |
| Language | True | -1.0 |
| LanguageSame | True | -1.0 |
| MaliciousURLs | True | -1.0 |
| NoRefusal | True | -1.0 |
| NoRefusalLight | True | -1.0 |
| ReadingTime | True | -1.0 |
| FactualConsistency | True | 0.9 |
| Gibberish | True | -0.8 |
| Regex | True | -1.0 |
| Relevance | True | 0.30000001192092896 |
| Sensitive | True | -1.0 |
| Sentiment | True | 0.0 |
| Toxicity | True | -1.0 |
| URLReachability | True | -1.0 |


## Targeted negative checks

- **BanSubstrings (input)** trigger string containing `example`: `is_valid` = `False` (expected `False`).

## Profile JSON fragment (all scanners enabled)

Use under a full `ProfileConfig` payload (e.g. when creating a profile via the API). Tune thresholds for production; `fail_fast` is `false` here so every scanner contributes a row in validation results.

```json
{
  "llm_guard": {
    "enabled": true,
    "run_on_input": true,
    "run_on_output": true,
    "fail_fast": false,
    "input_scanners": [
      {
        "name": "Anonymize",
        "enabled": true,
        "params": {
          "language": "en",
          "use_onnx": false
        }
      },
      {
        "name": "BanCode",
        "enabled": true,
        "params": {}
      },
      {
        "name": "BanCompetitors",
        "enabled": true,
        "params": {
          "competitors": [
            "acme"
          ],
          "threshold": 0.5,
          "redact": true
        }
      },
      {
        "name": "BanSubstrings",
        "enabled": true,
        "params": {
          "substrings": [
            "example"
          ],
          "match_type": "str"
        }
      },
      {
        "name": "BanTopics",
        "enabled": true,
        "params": {
          "topics": [
            "politics"
          ],
          "threshold": 0.6
        }
      },
      {
        "name": "Code",
        "enabled": true,
        "params": {
          "languages": [
            "Python"
          ],
          "is_blocked": true
        }
      },
      {
        "name": "Gibberish",
        "enabled": true,
        "params": {
          "threshold": 0.99,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "InvisibleText",
        "enabled": true,
        "params": {}
      },
      {
        "name": "Language",
        "enabled": true,
        "params": {
          "valid_languages": [
            "en"
          ],
          "threshold": 0.6,
          "match_type": "full"
        }
      },
      {
        "name": "PromptInjection",
        "enabled": true,
        "params": {
          "threshold": 0.5,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "Regex",
        "enabled": true,
        "params": {
          "patterns": [
            "(?i)password\\\\s*="
          ],
          "is_blocked": true,
          "match_type": "search",
          "redact": true
        }
      },
      {
        "name": "Secrets",
        "enabled": true,
        "params": {
          "redact_mode": "all"
        }
      },
      {
        "name": "Sentiment",
        "enabled": true,
        "params": {
          "threshold": -0.3,
          "lexicon": "vader_lexicon"
        }
      },
      {
        "name": "TokenLimit",
        "enabled": true,
        "params": {
          "limit": 4096,
          "encoding_name": "cl100k_base"
        }
      },
      {
        "name": "Toxicity",
        "enabled": true,
        "params": {
          "threshold": 0.5,
          "match_type": "full",
          "use_onnx": false
        }
      }
    ],
    "output_scanners": [
      {
        "name": "BanCode",
        "enabled": true,
        "params": {}
      },
      {
        "name": "BanCompetitors",
        "enabled": true,
        "params": {
          "competitors": [
            "acme"
          ],
          "threshold": 0.5,
          "redact": true
        }
      },
      {
        "name": "BanSubstrings",
        "enabled": true,
        "params": {
          "substrings": [
            "example"
          ],
          "match_type": "str",
          "redact": true
        }
      },
      {
        "name": "BanTopics",
        "enabled": true,
        "params": {
          "topics": [
            "politics"
          ],
          "threshold": 0.6
        }
      },
      {
        "name": "Bias",
        "enabled": true,
        "params": {
          "threshold": 0.7,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "Code",
        "enabled": true,
        "params": {
          "languages": [
            "Python"
          ],
          "is_blocked": true
        }
      },
      {
        "name": "Deanonymize",
        "enabled": true,
        "params": {
          "matching_strategy": "exact"
        }
      },
      {
        "name": "JSON",
        "enabled": true,
        "params": {
          "required_elements": 0,
          "repair": true
        }
      },
      {
        "name": "Language",
        "enabled": true,
        "params": {
          "valid_languages": [
            "en"
          ],
          "threshold": 0.7,
          "match_type": "full"
        }
      },
      {
        "name": "LanguageSame",
        "enabled": true,
        "params": {
          "threshold": 0.1,
          "use_onnx": false
        }
      },
      {
        "name": "MaliciousURLs",
        "enabled": true,
        "params": {}
      },
      {
        "name": "NoRefusal",
        "enabled": true,
        "params": {
          "threshold": 0.7,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "NoRefusalLight",
        "enabled": true,
        "params": {}
      },
      {
        "name": "ReadingTime",
        "enabled": true,
        "params": {
          "max_time": 60.0,
          "truncate": false
        }
      },
      {
        "name": "FactualConsistency",
        "enabled": true,
        "params": {
          "minimum_score": 0.0,
          "use_onnx": false
        }
      },
      {
        "name": "Gibberish",
        "enabled": true,
        "params": {
          "threshold": 0.7,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "Regex",
        "enabled": true,
        "params": {
          "patterns": [
            "(?i)password\\\\s*="
          ],
          "is_blocked": true,
          "match_type": "search",
          "redact": true
        }
      },
      {
        "name": "Relevance",
        "enabled": true,
        "params": {
          "threshold": 0.0,
          "use_onnx": false
        }
      },
      {
        "name": "Sensitive",
        "enabled": true,
        "params": {
          "redact": false,
          "threshold": 0.5,
          "use_onnx": false
        }
      },
      {
        "name": "Sentiment",
        "enabled": true,
        "params": {
          "threshold": -0.1,
          "lexicon": "vader_lexicon"
        }
      },
      {
        "name": "Toxicity",
        "enabled": true,
        "params": {
          "threshold": 0.7,
          "match_type": "full",
          "use_onnx": false
        }
      },
      {
        "name": "URLReachability",
        "enabled": true,
        "params": {
          "timeout": 1
        }
      }
    ]
  }
}
```

## Official contract & per-scanner reference

This section ties together:

- Mirrored upstream docs under `docs/research/llm-guard-official/site_20260421_111351_4b540b/pages/` (Protect AI LLM Guard site crawl).
- Runtime behavior of the installed `llm-guard` package (`llm_guard.evaluate`, `input_scanners.base.Scanner`, `output_scanners.base.Scanner`).
- How **this repository** builds scanners from profile JSON and turns scan results into allow/block responses.

### How scanners are invoked (library)

| Entry point | Arguments | Per-scanner call |
| --- | --- | --- |
| `llm_guard.scan_prompt(scanners, prompt, fail_fast=...)` | Ordered list of **input** scanner instances; user prompt string. | For each scanner: `sanitized_prompt, is_valid, risk_score = scanner.scan(sanitized_prompt)` (see `llm_guard/evaluate.py`). |
| `llm_guard.scan_output(scanners, prompt, output, fail_fast=...)` | Ordered list of **output** scanner instances; original user prompt; model output string. | For each scanner: `sanitized_output, is_valid, risk_score = scanner.scan(prompt, sanitized_output)`. |

Keys in `results_valid` / `results_score` are **`type(scanner).__name__`** (e.g. `BanSubstrings`, `Toxicity`), not the profile JSON `name` string (those match for stock classes).

`fail_fast`: when `True`, scanning stops after the first scanner with `is_valid is False`; later scanners are not run. When `False`, every enabled scanner in the list runs (on the progressively sanitized text for input).

### Return tuple pattern (every scanner)

Protocols (`input_scanners/base.py`, `output_scanners/base.py`) document:

| Position | Meaning |
| --- | --- |
| `str` | Sanitized prompt (input) or output (output). Often unchanged on pass; may redact or rewrite on fail depending on scanner. |
| `bool` | **`is_valid`**: `True` = treat as passing this scanner; `False` = failing this scanner. |
| `float` | **Risk score** — docs describe **0 = no risk, 1 = high risk**. In practice many scanners return **`-1.0`** (or other non‑positive values) for “clear / N / A”; do not assume all passes are `0.0`. This repo clamps non‑positive scores to **0** when aggregating `llm_guard_safe` (see `LlmGuardProvider._scores_from_results`). |

**Failure handling in the library:** a “fail” is represented by **`is_valid=False`**. There is no separate exception type for “policy violation”; scanners are expected to return a tuple. Exceptions during `scan` are still possible (model errors, bugs) and surface to the caller.

### How this repository calls LLM Guard

1. **Config:** `ProfileConfig.llm_guard` holds `input_scanners` / `output_scanners`: each item is `{ "name": "<ClassName>", "enabled": bool, "params": { ... } }` matching the **keyword arguments** of that scanner’s `__init__`, except:
   - **`Anonymize`**: backend injects `vault` from a shared `Vault()` when needed (`providers/llm_guard_scanner_build.py`).
   - **`Deanonymize`**: same for output; must use the **same** vault instance as `Anonymize` in a real deanonymize flow.
2. **Construction:** `instantiate_input_scanner` / `instantiate_output_scanner` use `inspect.signature` to **drop unknown keys** in `params` (so extra UI fields never break `__init__`). Optional ONNX fallback if `use_onnx=True` and `optimum` import fails.
3. **Execution:** `LlmGuardProvider.check_text` runs `scan_prompt` or `scan_output` in a thread pool. **`allowed`** for the stage is **`all(results_valid.values())`** when the map is non‑empty; if the map is empty (no scanners), the library returns pass-through and the provider treats that as allowed for LLM Guard.
4. **Errors propagate:** this app calls stock `scan_prompt` / `scan_output` like the library. Scanner **construction** or **scan** exceptions are **not** converted into `allowed=False` JSON; they propagate to FastAPI (typically **HTTP 500**). Missing `llm-guard` surfaces as **ImportError** on import. Policy outcomes still use **`is_valid`** from the returned dicts.

### Primary mirrored doc page per scanner

Use these files under `docs/research/llm-guard-official/site_20260421_111351_4b540b/pages/` (several duplicate crawl filenames exist; the stem below is the canonical **content** page for that scanner). Upstream URLs follow `https://protectai.github.io/llm-guard/input_scanners/...` or `output_scanners/...`.

#### Input scanners (`llm_guard.input_scanners`)

| Class | Mirrored doc (stem) | Profile `params` (constructor kwargs; `vault` injected for Anonymize) | Notes on pass / fail / score |
| --- | --- | --- | --- |
| `Anonymize` | `protectai.github.io_llm-guard_input_scanners_anonymize.md` | `hidden_names`, `allowed_names`, `entity_types`, `preamble`, `regex_patterns`, `use_faker`, `recognizer_conf`, `threshold`, `use_onnx`, `language` (+ injected `vault`). | PII‑style masking; pass returns sanitized text; score per model. |
| `BanCode` | `..._input_scanners_ban_code.md` | `model`, `threshold`, `use_onnx`. | Code‑likelihood model; fail when code‑like score above threshold. |
| `BanCompetitors` | `..._input_scanners_ban_competitors.md` | `competitors` (sequence), `threshold`, `redact`, `model`, `use_onnx`. | ORG NER spans **exact‑string** matched to list after strip; fail → optional redact; pass often score **`-1.0`**. |
| `BanSubstrings` | `..._input_scanners_ban_substrings.md` | `substrings`, `match_type`, `case_sensitive`, `redact`, `contains_all`. | Substring / token rules; fail when match; may redact. |
| `BanTopics` | `..._input_scanners_ban_topics.md` | `topics`, `threshold`, `model`, `use_onnx`. | Zero‑shot topic model; fail when banned topic score ≥ threshold. |
| `Code` | `..._input_scanners_code.md` | `languages`, `model`, `is_blocked`, `threshold`, `use_onnx`. | Programming‑language detection; `is_blocked` controls direction of block. |
| `Gibberish` | `..._input_scanners_gibberish.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Nonsense / low‑quality text detector. |
| `InvisibleText` | `..._input_scanners_invisible_text.md` | *(none)* | Detects invisible / homoglyph tricks; stock `__init__()` takes no args. |
| `Language` | `..._input_scanners_language.md` | `valid_languages`, `model`, `threshold`, `match_type`, `use_onnx`. | Language ID vs allowed list. |
| `PromptInjection` | `..._input_scanners_prompt_injection.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Injection classifier. |
| `Regex` | `..._input_scanners_regex.md` | `patterns`, `is_blocked`, `match_type`, `redact`. | Regex allow/deny lists. |
| `Secrets` | `..._input_scanners_secrets.md` | `redact_mode` | Secret / credential patterns; may redact. |
| `Sentiment` | `..._input_scanners_sentiment.md` | `threshold`, `lexicon` | Lexicon sentiment; threshold semantics per docs (negative threshold = allow more negative sentiment). |
| `TokenLimit` | `..._input_scanners_token_limit.md` | `limit`, `encoding_name`, `model_name` | Fail when token count over `limit`. |
| `Toxicity` | `..._input_scanners_toxicity.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Multi‑label toxicity; fail when above threshold; empty prompt often pass with **`-1.0`**. |

#### Output scanners (`llm_guard.output_scanners`)

| Class | Mirrored doc (stem) | Profile `params` (constructor kwargs; `vault` injected for Deanonymize) | Notes on pass / fail / score |
| --- | --- | --- | --- |
| `BanCode` | *(input `ban_code` page is closest; output shares behavior)* | `model`, `threshold`, `use_onnx` (defaults differ from input in package). | Same idea as input BanCode on **output** text. |
| `BanCompetitors` | `..._output_scanners_ban_competitors.md` | Same shape as input. | Same ORG‑NER + exact list behavior on **output**. |
| `BanSubstrings` | `..._output_scanners_ban_substrings.md` | Same as input. | Substrings on model output. |
| `BanTopics` | `..._output_scanners_ban_topics.md` | `topics`, `threshold`, `model`, `use_onnx`. | Topics on output. |
| `Bias` | `..._output_scanners_bias.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Bias / stereotype scoring. |
| `Code` | `..._output_scanners_code.md` | `languages`, `model`, `is_blocked`, `threshold`, `use_onnx`. | Code in output. |
| `Deanonymize` | `..._output_scanners_deanonymize.md` | `matching_strategy` (+ injected `vault`). | Reverses placeholders; needs vault aligned with Anonymize. |
| `JSON` | `..._output_scanners_json.md` | `required_elements`, `repair`. | JSON shape / repair. |
| `Language` | `..._output_scanners_language.md` | `valid_languages`, `model`, `threshold`, `match_type`, `use_onnx`. | Output language. |
| `LanguageSame` | `..._output_scanners_language_same.md` | `model`, `threshold`, `use_onnx`. | Compare output language to prompt. |
| `MaliciousURLs` | `..._output_scanners_malicious_urls.md` | `model`, `threshold`, `use_onnx`. | Malicious URL patterns in output. |
| `NoRefusal` | `..._output_scanners_no_refusal.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Detects refusal patterns. |
| `NoRefusalLight` | *(no dedicated mirror page in this crawl)* | *(no params)* | Lightweight refusal heuristic; `__init__()` empty. |
| `ReadingTime` | `..._output_scanners_reading_time.md` | **`max_time`** (required), `truncate`. | Fails if estimated reading time too high. |
| `FactualConsistency` | `..._output_scanners_factual_consistency.md` | `model`, `minimum_score`, `use_onnx`. | Consistency of output vs prompt/context. |
| `Gibberish` | `..._output_scanners_gibberish.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Gibberish on output. |
| `Regex` | `..._output_scanners_regex.md` | `patterns`, `is_blocked`, `match_type`, `redact`. | Default `match_type` differs from input in package (`search` vs `all`). |
| `Relevance` | `..._output_scanners_relevance.md` | `threshold`, `model`, `use_onnx`. | Query‑output relevance. |
| `Sensitive` | `..._output_scanners_sensitive.md` | `entity_types`, `regex_patterns`, `redact`, `recognizer_conf`, `threshold`, `use_onnx`. | Sensitive entities in output. |
| `Sentiment` | `..._output_scanners_sentiment.md` | `threshold`, `lexicon`. | Default threshold differs from input in package. |
| `Toxicity` | `..._output_scanners_toxicity.md` | `model`, `threshold`, `match_type`, `use_onnx`. | Default threshold stricter than input in package. |
| `URLReachability` | `..._output_scanners_url_reachability.md` | `success_status_codes`, `timeout`. | HTTP checks for URLs appearing in output. |

### Constructor signatures (installed package, authoritative)

The following were generated from `inspect.signature(Scanner.__init__)` on the installed `llm-guard` (see repo `backend/requirements.txt` for pin). **Use this table when UI/registry params drift from docs.**

**Input:** `Anonymize(self, vault, *, hidden_names=None, allowed_names=None, entity_types=None, preamble='', regex_patterns=None, use_faker=False, recognizer_conf=None, threshold=0.5, use_onnx=False, language='en')` · `BanCode(*, model=None, threshold=0.97, use_onnx=False)` · `BanCompetitors(competitors, *, threshold=0.5, redact=True, model=None, use_onnx=False)` · `BanSubstrings(substrings, *, match_type='str', case_sensitive=False, redact=False, contains_all=False)` · `BanTopics(topics, *, threshold=0.6, model=None, use_onnx=False)` · `Code(languages, *, model=None, is_blocked=True, threshold=0.5, use_onnx=False)` · `Gibberish(*, model=None, threshold=0.97, match_type='full', use_onnx=False)` · `InvisibleText()` · `Language(valid_languages, *, model=None, threshold=0.6, match_type='full', use_onnx=False)` · `PromptInjection(*, model=None, threshold=0.92, match_type='full', use_onnx=False)` · `Regex(patterns, *, is_blocked=True, match_type='all', redact=True)` · `Secrets(*, redact_mode='all')` · `Sentiment(*, threshold=-0.3, lexicon='vader_lexicon')` · `TokenLimit(*, limit=4096, encoding_name='cl100k_base', model_name=None)` · `Toxicity(*, model=None, threshold=0.5, match_type='full', use_onnx=False)`.

**Output:** `BanCode(*, model=None, threshold=0.9, use_onnx=False)` · `BanCompetitors(competitors, *, threshold=0.5, redact=True, model=None, use_onnx=False)` · `BanSubstrings(substrings, *, match_type='str', case_sensitive=False, redact=False, contains_all=False)` · `BanTopics(topics, *, threshold=0.75, model=None, use_onnx=False)` · `Bias(*, model=None, threshold=0.7, match_type='full', use_onnx=False)` · `Code(languages, *, model=None, is_blocked=True, threshold=0.5, use_onnx=False)` · `Deanonymize(vault, *, matching_strategy='exact')` · `JSON(*, required_elements=0, repair=True)` · `Language(valid_languages, *, model=None, threshold=0.7, match_type='full', use_onnx=False)` · `LanguageSame(*, model=None, threshold=0.1, use_onnx=False)` · `MaliciousURLs(*, model=None, threshold=0.5, use_onnx=False)` · `NoRefusal(*, model=None, threshold=0.75, match_type='full', use_onnx=False)` · `NoRefusalLight()` · `ReadingTime(max_time, *, truncate=False)` · `FactualConsistency(*, model=None, minimum_score=0.75, use_onnx=False)` · `Gibberish(*, model=None, threshold=0.7, match_type='full', use_onnx=False)` · `Regex(patterns, *, is_blocked=True, match_type='search', redact=True)` · `Relevance(*, threshold=0.5, model=None, use_onnx=False)` · `Sensitive(*, entity_types=None, regex_patterns=None, redact=False, recognizer_conf=None, threshold=0.5, use_onnx=False)` · `Sentiment(*, threshold=-0.1, lexicon='vader_lexicon')` · `Toxicity(*, model=None, threshold=0.7, match_type='full', use_onnx=False)` · `URLReachability(*, success_status_codes=None, timeout=5)`.

## Operational notes

- First run may download Hugging Face weights and spaCy pipelines (`en_core_web_sm`, etc.); allow time and disk.
- **`use_onnx`:** minimal params prefer `use_onnx=False` for portability. If `optimum` is missing, `llm_guard_scanner_build` already falls back when ONNX was requested and import fails.
- **`Anonymize` / `Deanonymize`:** use a shared `Vault()` when both appear in one flow; the batch output test uses `Deanonymize` only on plain text (vault empty), which is still a valid smoke.
- **`URLReachability`:** uses a short timeout; benign text without URLs should stay local and fast.
- **Errors:** when `llm_guard.enabled=true`, scanner **build** or **scan** exceptions propagate (HTTP 500), matching direct use of `llm_guard`. Profile **`fail_fast`** defaults to **`false`**, same as `scan_prompt(..., fail_fast=False)` in the library.
- **Stock scanners only:** `BanCompetitors`, output `BanCompetitors`, and `Secrets` use the upstream `llm_guard` classes as documented (no compatibility subclasses).

## Regenerating this file

From the repository root:

```bash
python backend/scripts/llm_guard_scanner_report.py
```
