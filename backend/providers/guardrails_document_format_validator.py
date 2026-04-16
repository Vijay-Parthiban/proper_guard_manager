"""Registered Guardrails `DocumentFormat` validator (JSON payload with base64 bytes).

Use with ``Guard.parse`` when the validated string is JSON:
``{"filename": "...", "mime_type": "...", "content_base64": "..."}``.

The HTTP route ``POST /validate/document-ingestion`` uses the same rules via
:func:`document_ingestion_check.check_document_base64_payload`.
"""

from __future__ import annotations

import json
from typing import Any, Callable, Dict

from guardrails.validator_base import (
    FailResult,
    PassResult,
    ValidationResult,
    Validator,
    register_validator,
)

from providers.document_ingestion_check import check_document_base64_payload, default_document_format_params


def _params_from_kwargs(kwargs: dict[str, Any]) -> dict[str, Any]:
    base = default_document_format_params()
    extra = {k: v for k, v in kwargs.items() if k in base}
    return {**base, **extra}


@register_validator(name="proper_guard/document_format", data_type="string")
class DocumentFormat(Validator):
    """Reject malformed or disallowed ingested documents (profile-driven params)."""

    def __init__(
        self,
        on_fail: Callable[..., Any] | None = None,
        **kwargs: Any,
    ) -> None:
        super().__init__(on_fail=on_fail, **kwargs)
        self._params = _params_from_kwargs(kwargs)

    def validate(self, value: str, metadata: Dict[str, Any]) -> ValidationResult:
        try:
            payload = json.loads(value)
        except json.JSONDecodeError as exc:
            return FailResult(
                error_message=f"DocumentFormat expects JSON string payload: {exc!s}",
            )
        if not isinstance(payload, dict):
            return FailResult(error_message="DocumentFormat JSON must be an object")
        filename = str(payload.get("filename") or "")
        mime = payload.get("mime_type")
        mime_s = str(mime) if mime is not None else None
        b64 = payload.get("content_base64")
        if not isinstance(b64, str) or not b64.strip():
            return FailResult(error_message="Missing content_base64 in JSON payload")
        meta = {**self._params, **metadata}
        ok, detail = check_document_base64_payload(filename, mime_s, b64, meta)
        if ok:
            return PassResult(metadata=metadata)
        return FailResult(error_message=detail or "Document format validation failed")
