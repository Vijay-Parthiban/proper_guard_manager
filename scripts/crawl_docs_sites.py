#!/usr/bin/env python3
"""
Local (non-MCP) Crawl4AI site crawler.

Why this exists:
- The Crawl4AI MCP backend can be unavailable in some environments.
- This script performs a breadth-first crawl, persists markdown to disk,
  and writes a manifest + a simple index for offline browsing/searching.

Usage:
  python scripts/crawl_docs_sites.py
  python scripts/crawl_docs_sites.py --target guardrails
  python scripts/crawl_docs_sites.py --target llm-guard
"""

from __future__ import annotations

import argparse
import asyncio
import json
import re
import sys
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable, Optional
from urllib.parse import urldefrag, urljoin, urlparse

from crawl4ai import AsyncWebCrawler, BrowserConfig, CacheMode, CrawlerRunConfig


def _force_utf8_stdio() -> None:
    """
    Crawl4AI (and its deps) sometimes prints unicode glyphs (e.g. arrows).
    On Windows, the default console encoding can be cp1252, which can crash.
    """

    for stream in (sys.stdout, sys.stderr):
        try:
            # Python 3.7+: TextIOWrapper has reconfigure()
            stream.reconfigure(encoding="utf-8", errors="replace")  # type: ignore[attr-defined]
        except Exception:  # noqa: BLE001
            pass


@dataclass(frozen=True)
class CrawlTarget:
    name: str
    entry_url: str
    output_dir: Path
    max_depth: int
    max_pages: int
    same_domain_only: bool
    include_patterns: list[str]
    exclude_patterns: list[str]
    politeness_delay_sec: float
    max_concurrent: int
    timeout_sec: int


@dataclass
class PageRecord:
    url: str
    depth: int
    ok: bool
    file: Optional[str] = None
    title: Optional[str] = None
    error: Optional[str] = None
    discovered_internal_links: int = 0


def _compile_patterns(patterns: Iterable[str]) -> list[re.Pattern[str]]:
    compiled: list[re.Pattern[str]] = []
    for p in patterns:
        if not p:
            continue
        compiled.append(re.compile(p))
    return compiled


def _matches_any(url: str, patterns: list[re.Pattern[str]]) -> bool:
    return any(p.search(url) for p in patterns)


def _normalize_url(base: str, href: str) -> Optional[str]:
    if not href:
        return None
    href = href.strip()
    if href.startswith(("mailto:", "tel:", "javascript:", "#")):
        return None
    absolute = urljoin(base, href)
    absolute, _frag = urldefrag(absolute)
    return absolute


def _safe_filename(url: str, max_len: int = 160) -> str:
    u = url.replace("https://", "").replace("http://", "")
    u = u.strip().strip("/")
    if not u:
        u = "root"
    u = re.sub(r"[^a-zA-Z0-9._/-]+", "_", u)
    u = u.replace("/", "__")
    if len(u) > max_len:
        u = u[:max_len]
    return f"{u}.md"


def _same_domain(u1: str, u2: str) -> bool:
    try:
        return urlparse(u1).netloc.lower() == urlparse(u2).netloc.lower()
    except Exception:
        return False


def _ensure_dirs(base_dir: Path) -> tuple[Path, Path]:
    pages_dir = base_dir / "pages"
    pages_dir.mkdir(parents=True, exist_ok=True)
    (base_dir / "assets").mkdir(parents=True, exist_ok=True)
    return base_dir, pages_dir


async def crawl_target(target: CrawlTarget) -> Path:
    run_dir = target.output_dir / f"run_{int(time.time())}"
    run_dir, pages_dir = _ensure_dirs(run_dir)

    include_re = _compile_patterns(target.include_patterns)
    exclude_re = _compile_patterns(target.exclude_patterns)

    queue: list[tuple[str, int]] = [(target.entry_url, 0)]
    seen: set[str] = set()
    records: list[PageRecord] = []

    browser_config = BrowserConfig(
        headless=True,
        viewport_width=1440,
        viewport_height=900,
        verbose=False,
    )
    crawler_config = CrawlerRunConfig(
        cache_mode=CacheMode.BYPASS,
        remove_overlay_elements=True,
        wait_for="css:body",
        page_timeout=target.timeout_sec * 1000,
        screenshot=False,
    )

    sem = asyncio.Semaphore(max(1, target.max_concurrent))

    async def fetch_one(url: str, depth: int) -> tuple[PageRecord, list[str]]:
        async with sem:
            await asyncio.sleep(max(0.0, target.politeness_delay_sec))
            try:
                result = await crawler.arun(url=url, config=crawler_config)
                if not result.success:
                    return (
                        PageRecord(url=url, depth=depth, ok=False, error=result.error_message),
                        [],
                    )

                markdown = result.markdown or ""
                title = (result.metadata or {}).get("title")
                internal_links = (result.links or {}).get("internal", []) or []
                discovered: list[str] = []
                for href in internal_links:
                    # Crawl4AI may return links as strings OR dict records.
                    if isinstance(href, dict):
                        href_val = href.get("href") or href.get("url") or href.get("link")
                    else:
                        href_val = href
                    n = _normalize_url(url, href_val) if isinstance(href_val, str) else None
                    if n:
                        discovered.append(n)

                filename = _safe_filename(url)
                file_path = pages_dir / filename
                file_path.write_text(
                    f"# {title or url}\n\n"
                    f"URL: {url}\n\n"
                    f"{markdown}",
                    encoding="utf-8",
                )

                rec = PageRecord(
                    url=url,
                    depth=depth,
                    ok=True,
                    file=str(file_path.relative_to(run_dir)).replace("\\", "/"),
                    title=title,
                    discovered_internal_links=len(discovered),
                )
                return rec, discovered
            except Exception as e:  # noqa: BLE001
                return PageRecord(url=url, depth=depth, ok=False, error=str(e)), []

    def eligible(u: str) -> bool:
        if target.same_domain_only and not _same_domain(target.entry_url, u):
            return False
        if exclude_re and _matches_any(u, exclude_re):
            return False
        if include_re and not _matches_any(u, include_re):
            return False
        return True

    async with AsyncWebCrawler(config=browser_config) as crawler:
        in_flight: set[asyncio.Task] = set()
        discovered_map: dict[asyncio.Task, tuple[str, int]] = {}

        while queue and len(records) < target.max_pages:
            # Fill concurrency window.
            while queue and len(in_flight) < target.max_concurrent and len(records) + len(in_flight) < target.max_pages:
                url, depth = queue.pop(0)
                if url in seen:
                    continue
                if depth > target.max_depth:
                    continue
                if not eligible(url):
                    continue
                seen.add(url)
                t = asyncio.create_task(fetch_one(url, depth))
                in_flight.add(t)
                discovered_map[t] = (url, depth)

            if not in_flight:
                break

            done, in_flight = await asyncio.wait(in_flight, return_when=asyncio.FIRST_COMPLETED)
            for t in done:
                _url, depth = discovered_map.pop(t, ("", 0))
                rec, new_urls = await t
                records.append(rec)
                if rec.ok and depth < target.max_depth:
                    for nu in new_urls:
                        if nu not in seen and eligible(nu):
                            queue.append((nu, depth + 1))

        # Drain any remaining tasks (bounded by max_pages).
        if in_flight and len(records) < target.max_pages:
            done, _pending = await asyncio.wait(in_flight)
            for t in done:
                rec, new_urls = await t
                records.append(rec)
                # We intentionally do not expand queue during drain to keep run bounded/predictable.

    manifest = {
        "schema_version": "1.0",
        "mode": "local_bfs",
        "target": asdict(target) | {"output_dir": str(target.output_dir)},
        "run_dir": str(run_dir),
        "started_from": target.entry_url,
        "totals": {
            "pages_ok": sum(1 for r in records if r.ok),
            "pages_failed": sum(1 for r in records if not r.ok),
            "pages_total": len(records),
        },
        "pages": [asdict(r) for r in records],
    }
    manifest_path = run_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest_path


def build_targets(repo_root: Path) -> dict[str, CrawlTarget]:
    docs_dir = repo_root / "docs" / "crawls"
    return {
        "guardrails": CrawlTarget(
            name="guardrails",
            entry_url="https://guardrailsai.com/guardrails/docs",
            output_dir=docs_dir / "guardrails-docs",
            max_depth=5,
            # Guardrails docs are large; keep bounded and rerunnable.
            max_pages=400,
            same_domain_only=True,
            # Treat these as regexes.
            include_patterns=[
                r"guardrailsai\.com/guardrails/docs",
                r"guardrailsai\.com/guardrails/hub",
                r"guardrailsai\.com/guardrails/validators",
                r"guardrailsai\.com/guardrails/integrations",
                r"guardrailsai\.com/guardrails/api",
                r"guardrailsai\.com/guardrails/concepts",
            ],
            exclude_patterns=[
                r"/blog",
                r"/pricing",
                r"/careers",
                r"/privacy",
                r"/terms",
                r"/press",
                r"/community",
                r"/events",
            ],
            politeness_delay_sec=0.75,
            max_concurrent=2,
            timeout_sec=60,
        ),
        "llm-guard": CrawlTarget(
            name="llm-guard",
            entry_url="https://github.com/protectai/llm-guard",
            output_dir=docs_dir / "llm-guard-github",
            # GitHub web UI crawling is very slow; this is intentionally small.
            # For full fidelity, prefer cloning the repo locally.
            max_depth=2,
            max_pages=120,
            same_domain_only=True,
            include_patterns=[
                r"github\.com/protectai/llm-guard$",
                r"github\.com/protectai/llm-guard/blob/",
                r"github\.com/protectai/llm-guard/tree/",
            ],
            exclude_patterns=[
                r"/issues",
                r"/pulls?",
                r"/commit(s)?/",
                r"/actions",
                r"/releases",
                r"/tags",
                r"/contributors",
                r"/graphs",
                r"/network",
                r"/security",
                r"/branches",
                r"/watchers",
                r"/stargazers",
                r"/forks",
                r"/sponsors",
                r"/compare",
                r"/search",
            ],
            politeness_delay_sec=0.5,
            max_concurrent=2,
            timeout_sec=60,
        ),
    }


def write_index(repo_root: Path, manifest_paths: list[Path]) -> Path:
    out = repo_root / "docs" / "CRAWL_INDEX.md"
    lines: list[str] = [
        "# Documentation crawl index",
        "",
        "This index is generated by `scripts/crawl_docs_sites.py`.",
        "",
    ]
    for mp in manifest_paths:
        try:
            data = json.loads(mp.read_text(encoding="utf-8"))
        except Exception:  # noqa: BLE001
            continue
        target = data.get("target", {}).get("name", "unknown")
        run_dir = Path(data.get("run_dir", mp.parent))
        pages = data.get("pages", [])
        ok = data.get("totals", {}).get("pages_ok", 0)
        failed = data.get("totals", {}).get("pages_failed", 0)

        lines.extend(
            [
                f"## {target}",
                "",
                f"- **manifest**: `{mp.relative_to(repo_root).as_posix()}`",
                f"- **run dir**: `{run_dir.relative_to(repo_root).as_posix()}`",
                f"- **pages ok / failed**: {ok} / {failed}",
                "",
            ]
        )

        # List first N pages (keep it readable)
        max_list = 200
        for p in pages[:max_list]:
            url = p.get("url")
            rel_file = p.get("file")
            title = p.get("title") or url
            if rel_file:
                link = (run_dir / rel_file).relative_to(repo_root).as_posix()
                lines.append(f"- [{title}]({link})")
            elif url:
                lines.append(f"- {title} (`{url}`)")
        if len(pages) > max_list:
            lines.append(f"- … and {len(pages) - max_list} more")
        lines.append("")

    out.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    return out


async def run(selected: Optional[str]) -> int:
    repo_root = Path(__file__).resolve().parents[1]
    targets = build_targets(repo_root)
    chosen: list[CrawlTarget]
    if selected:
        if selected not in targets:
            raise SystemExit(f"Unknown target: {selected}. Valid: {', '.join(targets.keys())}")
        chosen = [targets[selected]]
    else:
        # Default to Guardrails docs only; GitHub crawling is intentionally opt-in.
        chosen = [targets["guardrails"]]

    manifest_paths: list[Path] = []
    for t in chosen:
        t.output_dir.mkdir(parents=True, exist_ok=True)
        mp = await crawl_target(t)
        manifest_paths.append(mp)

    write_index(repo_root, manifest_paths)
    return 0


def main() -> int:
    _force_utf8_stdio()
    ap = argparse.ArgumentParser()
    ap.add_argument("--target", choices=["guardrails", "llm-guard"], default=None)
    args = ap.parse_args()
    return asyncio.run(run(args.target))


if __name__ == "__main__":
    raise SystemExit(main())

