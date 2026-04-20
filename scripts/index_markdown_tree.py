#!/usr/bin/env python3
"""
Generate a simple markdown index for a directory tree.

Example:
  python scripts/index_markdown_tree.py docs/crawls/llm-guard-repo docs/LLM_GUARD_REPO_INDEX.md
"""

from __future__ import annotations

import argparse
from pathlib import Path


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("root_dir")
    ap.add_argument("output_file")
    ap.add_argument("--glob", default="**/*.md")
    args = ap.parse_args()

    root = Path(args.root_dir).resolve()
    out = Path(args.output_file).resolve()

    files = sorted([p for p in root.glob(args.glob) if p.is_file()])

    rel_root = out.parent.resolve()
    lines: list[str] = [
        f"# Index: `{root.name}`",
        "",
        f"Root: `{root}`",
        "",
        f"Total markdown files: **{len(files)}**",
        "",
    ]

    for p in files:
        rel_from_repo = p.relative_to(rel_root).as_posix()
        rel_inside_root = p.relative_to(root).as_posix()
        lines.append(f"- [{rel_inside_root}]({rel_from_repo})")

    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines).rstrip() + "\n", encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

