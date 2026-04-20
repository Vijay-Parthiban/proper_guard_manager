"""Normalize cache paths before LLM Guard / tiktoken / HuggingFace load (avoids Windows EINVAL in some setups)."""

from __future__ import annotations

import os
import sys
from pathlib import Path

_CONFIGURED = False


def configure_llm_guard_runtime_env() -> None:
    """Set cache dirs once per process (safe to call multiple times).

    tiktoken and transformers may mmap cache files; short or exotic temp paths on Windows
    can raise ``OSError: [Errno 22] Invalid argument``. Using a stable directory under the
    user profile avoids many of those failures in CI and local dev.
    """
    global _CONFIGURED
    if _CONFIGURED:
        return
    _CONFIGURED = True

    root = Path.home() / ".cache" / "proper-guardrails-manager"
    tik = root / "tiktoken"
    hf = root / "huggingface"
    hub = hf / "hub"
    for p in (root, tik, hf, hub):
        try:
            p.mkdir(parents=True, exist_ok=True)
        except OSError:
            pass

    os.environ.setdefault("TIKTOKEN_CACHE_DIR", str(tik))
    os.environ.setdefault("HF_HOME", str(hf))
    os.environ.setdefault("HF_HUB_CACHE", str(hub))
    # Reduce odd mmap edge cases on Windows when loading small tokenizer blobs
    if sys.platform == "win32":
        os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")
