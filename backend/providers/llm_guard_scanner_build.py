"""Build LLM Guard scanner instances from profile config (names + JSON params).

Official project: https://github.com/protectai/llm-guard — scanner list and docs:
https://protectai.github.io/llm-guard/

Constructor kwargs are filtered to each class ``__init__`` (same as configuring scanners in Python).
Execution uses ``llm_guard.scan_prompt`` / ``llm_guard.scan_output`` from :mod:`providers.llm_guard_provider`.
"""

from __future__ import annotations

import errno
import inspect
import sys
from typing import TYPE_CHECKING, Any

from providers.llm_runtime_env import configure_llm_guard_runtime_env
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem

configure_llm_guard_runtime_env()

if TYPE_CHECKING:
    from llm_guard.input_scanners.base import Scanner as InputScanner
    from llm_guard.output_scanners.base import Scanner as OutputScanner


def _filter_init_kwargs(cls: type, params: dict[str, Any]) -> dict[str, Any]:
    sig = inspect.signature(cls.__init__)
    allowed = {p.name for p in sig.parameters.values() if p.name != "self"}
    return {k: v for k, v in params.items() if k in allowed}


def _coerce_competitors_list(raw: Any) -> list[str]:
    """Accept UI/API shapes: string[], a single comma-separated string, etc."""
    if raw is None:
        return []
    if isinstance(raw, str):
        parts = [p.strip() for p in raw.replace("\n", ",").split(",")]
        return [p for p in parts if p]
    if isinstance(raw, (list, tuple)):
        return [str(x).strip() for x in raw if str(x).strip()]
    s = str(raw).strip()
    return [s] if s else []


def _expand_competitor_names_for_ner_matching(names: list[str]) -> list[str]:
    """LLM Guard uses ``entity['word'] in competitors`` (exact match). NER emits title case (e.g. ``Microsoft``).

    Users often type lowercase in the profile; expand common case variants so matching works.
    """
    seen: set[str] = set()
    out: list[str] = []
    for base in names:
        for v in (base, base.lower(), base.upper(), base.title()):
            if v and v not in seen:
                seen.add(v)
                out.append(v)
    return out


def _apply_ban_competitors_params(params: dict[str, Any]) -> None:
    names = _coerce_competitors_list(params.get("competitors"))
    params["competitors"] = _expand_competitor_names_for_ner_matching(names)


def _apply_url_reachability_params(params: dict[str, Any]) -> None:
    """``success_status_codes`` must be ``list[int]`` (see llm-guard ``URLReachability``)."""
    raw = params.get("success_status_codes")
    if raw is None:
        return
    if isinstance(raw, (list, tuple)) and len(raw) == 0:
        params.pop("success_status_codes", None)
        return
    if not isinstance(raw, (list, tuple)):
        return
    out: list[int] = []
    for x in raw:
        out.append(int(x))
    params["success_status_codes"] = out


def needs_shared_vault(cfg: LlmGuardConfig) -> bool:
    for s in cfg.input_scanners:
        if s.enabled and s.name == "Anonymize":
            return True
    for s in cfg.output_scanners:
        if s.enabled and s.name == "Deanonymize":
            return True
    return False


def instantiate_input_scanner(
    item: LlmGuardScannerItem,
    *,
    vault: Any | None,
) -> InputScanner:
    import llm_guard.input_scanners as ins

    if item.name == "get_scanner_by_name" or item.name not in ins.__all__:
        raise ValueError(f"Unknown input scanner: {item.name}")

    cls = getattr(ins, item.name)
    if not isinstance(cls, type):
        raise ValueError(f"Not a scanner class: {item.name}")
    params = dict(item.params)
    if item.name == "Anonymize":
        from llm_guard.vault import Vault

        params["vault"] = vault or Vault()
    if item.name == "BanCompetitors":
        _apply_ban_competitors_params(params)
    kwargs = _filter_init_kwargs(cls, params)
    try:
        return cls(**kwargs)
    except (ModuleNotFoundError, ImportError) as exc:
        if kwargs.get("use_onnx") is True and "optimum" in str(exc).lower():
            kwargs = {**kwargs, "use_onnx": False}
            return cls(**kwargs)
        raise
    except OSError as exc:
        if _should_retry_oserror_scanner(item.name, exc, kwargs):
            return _retry_scanner_instantiation(cls, item.name, kwargs, exc)
        raise


def instantiate_output_scanner(
    item: LlmGuardScannerItem,
    *,
    vault: Any | None,
) -> OutputScanner:
    import llm_guard.output_scanners as outs

    if item.name == "get_scanner_by_name" or item.name not in outs.__all__:
        raise ValueError(f"Unknown output scanner: {item.name}")

    cls = getattr(outs, item.name)
    if not isinstance(cls, type):
        raise ValueError(f"Not a scanner class: {item.name}")
    params = dict(item.params)
    if item.name == "Deanonymize":
        from llm_guard.vault import Vault

        params["vault"] = vault or Vault()
    if item.name == "BanCompetitors":
        _apply_ban_competitors_params(params)
    if item.name == "URLReachability":
        _apply_url_reachability_params(params)
    kwargs = _filter_init_kwargs(cls, params)
    try:
        return cls(**kwargs)
    except (ModuleNotFoundError, ImportError) as exc:
        if kwargs.get("use_onnx") is True and "optimum" in str(exc).lower():
            kwargs = {**kwargs, "use_onnx": False}
            return cls(**kwargs)
        raise
    except OSError as exc:
        if _should_retry_oserror_scanner(item.name, exc, kwargs):
            return _retry_scanner_instantiation(cls, item.name, kwargs, exc)
        raise


def _oserror_retryable(exc: BaseException) -> bool:
    e = getattr(exc, "errno", None)
    if e in (errno.EINVAL, 22):
        return True
    if sys.platform == "win32" and isinstance(exc, OSError) and "Invalid argument" in str(exc):
        return True
    return False


def _should_retry_oserror_scanner(name: str, exc: BaseException, kwargs: dict[str, Any]) -> bool:
    if not _oserror_retryable(exc):
        return False
    if kwargs.get("use_onnx") is True:
        return True
    return name == "TokenLimit"


def _retry_scanner_instantiation(
    cls: type,
    name: str,
    kwargs: dict[str, Any],
    original: OSError,
) -> Any:
    if kwargs.get("use_onnx") is True:
        try:
            return cls(**{**kwargs, "use_onnx": False})
        except OSError:
            pass
    if name == "TokenLimit":
        enc = str(kwargs.get("encoding_name") or "cl100k_base")
        if enc != "gpt2":
            try:
                return cls(**{**kwargs, "encoding_name": "gpt2"})
            except OSError:
                pass
        if kwargs.get("model_name"):
            try:
                kw2 = {k: v for k, v in kwargs.items() if k != "model_name"}
                return cls(**kw2)
            except OSError:
                pass
    raise original


def build_input_scanner_list(cfg: LlmGuardConfig, vault: Any | None) -> list:
    out = []
    for item in cfg.input_scanners:
        if not item.enabled:
            continue
        out.append(instantiate_input_scanner(item, vault=vault))
    return out


def build_output_scanner_list(cfg: LlmGuardConfig, vault: Any | None) -> list:
    out = []
    for item in cfg.output_scanners:
        if not item.enabled:
            continue
        out.append(instantiate_output_scanner(item, vault=vault))
    return out
