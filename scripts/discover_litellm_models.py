"""
Print models from a running LiteLLM proxy (e.g. Docker on localhost:4000).

Usage (from repo root):
  set LITELLM_MASTER_KEY=your-key-from-litellm-config.yaml
  python scripts/discover_litellm_models.py

Or with env file:
  cd backend && copy ..\\.env.example .env  # then set LITELLM_MASTER_KEY
  python ..\\scripts\\discover_litellm_models.py
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path

import httpx


def main() -> None:
    root = Path(__file__).resolve().parents[1]
    backend = root / "backend"
    if str(backend) not in sys.path:
        sys.path.insert(0, str(backend))

    os.chdir(backend)
    from config import get_settings  # noqa: E402

    s = get_settings()
    base = s.litellm_base_url.rstrip("/")
    key = s.litellm_master_key
    r = httpx.get(f"{base}/v1/models", headers={"Authorization": f"Bearer {key}"}, timeout=30.0)
    r.raise_for_status()
    data = r.json()
    print(json.dumps(data, indent=2))
    ids = [x.get("id") for x in data.get("data", []) if x.get("id")]

    def _likely_groq_or_nim(alias: str) -> bool:
        a = alias.lower()
        if a.startswith("gpt-oss:"):
            return False
        if "ollama" in a:
            return False
        return True

    filtered = [i for i in ids if i and _likely_groq_or_nim(i)]
    print("\n# Suggested LITELLM_EXTRA_ALLOWED_MODEL_IDS (heuristic: drop gpt-oss:* Ollama-style aliases):\n")
    print(",".join(filtered))
    print("\n# All ids from proxy (including Ollama etc.):\n")
    print(",".join(ids))


if __name__ == "__main__":
    main()
