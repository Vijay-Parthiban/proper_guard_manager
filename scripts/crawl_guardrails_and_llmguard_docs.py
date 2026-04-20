"""
Batch-fetch public docs with Crawl4AI (AsyncWebCrawler) into docs/_crawled/.

Run with a Python that has crawl4ai installed, e.g.:
  set PYTHONUTF8=1
  python scripts/crawl_guardrails_and_llmguard_docs.py
"""
from __future__ import annotations

import asyncio
import re
import sys
from pathlib import Path

# LLM Guard: pages linked from https://github.com/protectai/llm-guard README (docs site)
LLM_GUARD_URLS = [
    "https://protectai.github.io/llm-guard/",
    "https://protectai.github.io/llm-guard/api/overview/",
    "https://protectai.github.io/llm-guard/changelog/",
    # Input scanners (README list)
    "https://protectai.github.io/llm-guard/input_scanners/anonymize/",
    "https://protectai.github.io/llm-guard/input_scanners/ban_code/",
    "https://protectai.github.io/llm-guard/input_scanners/ban_competitors/",
    "https://protectai.github.io/llm-guard/input_scanners/ban_substrings/",
    "https://protectai.github.io/llm-guard/input_scanners/ban_topics/",
    "https://protectai.github.io/llm-guard/input_scanners/code/",
    "https://protectai.github.io/llm-guard/input_scanners/gibberish/",
    "https://protectai.github.io/llm-guard/input_scanners/invisible_text/",
    "https://protectai.github.io/llm-guard/input_scanners/language/",
    "https://protectai.github.io/llm-guard/input_scanners/prompt_injection/",
    "https://protectai.github.io/llm-guard/input_scanners/regex/",
    "https://protectai.github.io/llm-guard/input_scanners/secrets/",
    "https://protectai.github.io/llm-guard/input_scanners/sentiment/",
    "https://protectai.github.io/llm-guard/input_scanners/token_limit/",
    "https://protectai.github.io/llm-guard/input_scanners/toxicity/",
    # Output scanners (README list)
    "https://protectai.github.io/llm-guard/output_scanners/ban_code/",
    "https://protectai.github.io/llm-guard/output_scanners/ban_competitors/",
    "https://protectai.github.io/llm-guard/output_scanners/ban_substrings/",
    "https://protectai.github.io/llm-guard/output_scanners/ban_topics/",
    "https://protectai.github.io/llm-guard/output_scanners/bias/",
    "https://protectai.github.io/llm-guard/output_scanners/code/",
    "https://protectai.github.io/llm-guard/output_scanners/deanonymize/",
    "https://protectai.github.io/llm-guard/output_scanners/factual_consistency/",
    "https://protectai.github.io/llm-guard/output_scanners/gibberish/",
    "https://protectai.github.io/llm-guard/output_scanners/json/",
    "https://protectai.github.io/llm-guard/output_scanners/language/",
    "https://protectai.github.io/llm-guard/output_scanners/language_same/",
    "https://protectai.github.io/llm-guard/output_scanners/malicious_urls/",
    "https://protectai.github.io/llm-guard/output_scanners/no_refusal/",
    "https://protectai.github.io/llm-guard/output_scanners/reading_time/",
    "https://protectai.github.io/llm-guard/output_scanners/regex/",
    "https://protectai.github.io/llm-guard/output_scanners/relevance/",
    "https://protectai.github.io/llm-guard/output_scanners/sensitive/",
    "https://protectai.github.io/llm-guard/output_scanners/sentiment/",
    "https://protectai.github.io/llm-guard/output_scanners/toxicity/",
    "https://protectai.github.io/llm-guard/output_scanners/url_reachability/",
]

# Guardrails AI (public docs root + common guides; full index may live at snowglobe llms.txt)
GUARDRAILS_URLS = [
    "https://www.guardrailsai.com/docs",
    "https://www.guardrailsai.com/docs/how_to_guides/installation",
    "https://www.guardrailsai.com/docs/how_to_guides/jupyter_notebook",
    "https://www.guardrailsai.com/docs/concepts/guards",
    "https://www.guardrailsai.com/docs/concepts/validators",
    "https://www.guardrailsai.com/docs/how_to_guides/hosting_with_docker",
    "https://www.guardrailsai.com/docs/integrations/langchain",
    "https://www.guardrailsai.com/docs/integrations/llama_index",
    "https://www.guardrailsai.com/docs/integrations/openai",
    "https://guardrailsai.com/hub",
]


def _slug(url: str) -> str:
    u = url.rstrip("/").replace("https://", "").replace("http://", "")
    u = re.sub(r"[^a-zA-Z0-9._-]+", "_", u)[:180]
    return u or "page"


async def main() -> int:
    out_dir = Path(__file__).resolve().parents[1] / "docs" / "_crawled"
    out_dir.mkdir(parents=True, exist_ok=True)

    try:
        from crawl4ai import AsyncWebCrawler  # noqa: PLC0415
    except ImportError:
        print("Install crawl4ai in this environment: pip install crawl4ai", file=sys.stderr)
        return 1

    urls = LLM_GUARD_URLS + GUARDRAILS_URLS
    ok, fail = 0, 0

    async with AsyncWebCrawler() as crawler:
        for url in urls:
            path = out_dir / f"{_slug(url)}.md"
            try:
                result = await crawler.arun(url)
                if not result.success:
                    fail += 1
                    path.write_text(f"# Fetch failed\n\nURL: {url}\n", encoding="utf-8")
                    continue
                md = result.markdown or result.cleaned_html or ""
                path.write_text(f"<!-- source: {url} -->\n\n{md}", encoding="utf-8")
                ok += 1
            except Exception as exc:  # noqa: BLE001
                fail += 1
                path.write_text(f"# Error\n\nURL: {url}\n\n{exc!s}\n", encoding="utf-8")

    index = out_dir / "INDEX.txt"
    index.write_text(
        f"ok={ok} fail={fail} total={len(urls)}\n\n" + "\n".join(urls),
        encoding="utf-8",
    )
    print(f"Wrote markdown under {out_dir} (ok={ok} fail={fail})")
    return 0 if fail == 0 else 2


if __name__ == "__main__":
    raise SystemExit(asyncio.run(main()))
