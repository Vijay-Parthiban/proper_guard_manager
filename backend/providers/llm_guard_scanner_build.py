"""Build LLM Guard scanner instances from profile config (names + JSON params)."""

from __future__ import annotations

import inspect
from typing import TYPE_CHECKING, Any

from providers.llm_guard_compat import BanCompetitorsInput, BanCompetitorsOutput, CompatSecretsScanner
from schemas.profile import LlmGuardConfig, LlmGuardScannerItem

if TYPE_CHECKING:
    from llm_guard.input_scanners.base import Scanner as InputScanner
    from llm_guard.output_scanners.base import Scanner as OutputScanner


def _filter_init_kwargs(cls: type, params: dict[str, Any]) -> dict[str, Any]:
    sig = inspect.signature(cls.__init__)
    allowed = {p.name for p in sig.parameters.values() if p.name != "self"}
    return {k: v for k, v in params.items() if k in allowed}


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
    if item.name == "BanCompetitors":
        cls = BanCompetitorsInput
    if item.name == "Secrets":
        cls = CompatSecretsScanner
    if not isinstance(cls, type):
        raise ValueError(f"Not a scanner class: {item.name}")
    params = dict(item.params)
    if item.name == "Anonymize":
        from llm_guard.vault import Vault

        params["vault"] = vault or Vault()
    kwargs = _filter_init_kwargs(cls, params)
    try:
        return cls(**kwargs)
    except (ModuleNotFoundError, ImportError) as exc:
        # Common failure: user enabled ONNX but optimum isn't installed.
        # Fall back to PyTorch mode instead of failing the whole LLM Guard stage.
        if kwargs.get("use_onnx") is True and "optimum" in str(exc).lower():
            kwargs = {**kwargs, "use_onnx": False}
            return cls(**kwargs)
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
    if item.name == "BanCompetitors":
        cls = BanCompetitorsOutput
    if not isinstance(cls, type):
        raise ValueError(f"Not a scanner class: {item.name}")
    params = dict(item.params)
    if item.name == "Deanonymize":
        from llm_guard.vault import Vault

        params["vault"] = vault or Vault()
    kwargs = _filter_init_kwargs(cls, params)
    try:
        return cls(**kwargs)
    except (ModuleNotFoundError, ImportError) as exc:
        if kwargs.get("use_onnx") is True and "optimum" in str(exc).lower():
            kwargs = {**kwargs, "use_onnx": False}
            return cls(**kwargs)
        raise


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
