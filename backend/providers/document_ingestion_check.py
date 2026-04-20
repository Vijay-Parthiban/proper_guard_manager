"""Binary document format checks for ingestion (extensions, MIME, size, light magic sniffing)."""

from __future__ import annotations

import base64
import os
from typing import Any


def _ext_from_filename(filename: str) -> str:
    base = os.path.basename(filename or "")
    _, ext = os.path.splitext(base)
    return ext.lower()


def _sniff_magic(raw: bytes) -> str | None:
    if len(raw) >= 5 and raw[:5] == b"%PDF-":
        return "application/pdf"
    if len(raw) >= 8 and raw[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if len(raw) >= 3 and raw[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if len(raw) >= 4 and raw[:2] == b"PK":
        # ZIP-based: docx, pptx, xlsx
        return "application/zip"
    try:
        raw.decode("utf-8")
        return "text/plain"
    except UnicodeDecodeError:
        return None


def default_document_format_params() -> dict[str, Any]:
    return {
        "allowed_extensions": [".pdf", ".txt", ".md", ".docx", ".html"],
        "allowed_mime_types": [
            "application/pdf",
            "text/plain",
            "text/markdown",
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            "text/html",
        ],
        "min_bytes": 1,
        "max_bytes": 25_000_000,
        "magic_sniff": True,
        "require_mime_extension_agreement": False,
    }


def merge_document_format_params_from_profile(validators: list[Any]) -> dict[str, Any]:
    """Merge params from all enabled ``DocumentFormat`` validators; defaults fill gaps."""
    keys = frozenset(default_document_format_params().keys())
    merged = default_document_format_params()
    for v in validators:
        if getattr(v, "enabled", False) and getattr(v, "name", "") == "DocumentFormat":
            p = getattr(v, "params", None) or {}
            if isinstance(p, dict):
                merged.update({k: val for k, val in p.items() if k in keys})
    return merged


def check_document_bytes(
    filename: str,
    mime_type: str | None,
    raw: bytes,
    params: dict[str, Any],
) -> tuple[bool, str]:
    """Return (ok, detail_message)."""
    p = {**default_document_format_params(), **params}
    min_b = int(p.get("min_bytes", 1))
    max_b = int(p.get("max_bytes", 25_000_000))
    if len(raw) < min_b:
        return False, f"Document too small: {len(raw)} bytes (min {min_b})"
    if len(raw) > max_b:
        return False, f"Document too large: {len(raw)} bytes (max {max_b})"

    ext = _ext_from_filename(filename)
    allowed_ext = [str(x).lower() for x in (p.get("allowed_extensions") or [])]
    if allowed_ext and ext and ext not in allowed_ext:
        return False, f"Extension {ext!r} not in allowed list {allowed_ext}"

    allowed_mt = [str(x).lower() for x in (p.get("allowed_mime_types") or [])]
    mt = (mime_type or "").strip().lower() or None
    if allowed_mt and mt and mt not in allowed_mt:
        return False, f"MIME type {mt!r} not in allowed list {allowed_mt}"

    if p.get("require_mime_extension_agreement") and ext and mt:
        # Loose map: only flag obvious mismatches
        pdf_like = {".pdf"} == {ext} and "pdf" not in mt
        txt_like = ext in {".txt", ".md", ".html"} and mt and not mt.startswith("text/")
        if pdf_like or (ext == ".docx" and "wordprocessingml" not in mt and "zip" not in mt):
            return False, f"MIME type {mt!r} does not match extension {ext!r}"

    if p.get("magic_sniff"):
        sniff = _sniff_magic(raw)
        if ext == ".pdf" and sniff and sniff != "application/pdf":
            return False, "File claims .pdf but content does not look like a PDF"
        if ext in {".png", ".jpg", ".jpeg"} and sniff:
            if ext == ".png" and sniff != "image/png":
                return False, "File claims .png but content is not PNG"
            if ext in {".jpg", ".jpeg"} and sniff != "image/jpeg":
                return False, "File claims .jpeg but content is not JPEG"

    return True, "Document format checks passed"


def check_document_base64_payload(
    filename: str,
    mime_type: str | None,
    content_base64: str,
    params: dict[str, Any],
) -> tuple[bool, str]:
    try:
        raw = base64.b64decode(content_base64, validate=True)
    except Exception as exc:  # noqa: BLE001
        return False, f"Invalid base64 document body: {exc!s}"
    return check_document_bytes(filename, mime_type, raw, params)


def decode_document_base64_payload(content_base64: str) -> bytes:
    """Decode validated base64 body (call after format checks pass)."""
    return base64.b64decode(content_base64, validate=True)


def text_for_llm_guard_document_scan(raw: bytes) -> str:
    """Turn document bytes into a string for ``scan_prompt`` (UTF-8 with replacement)."""
    if not raw:
        return ""
    return raw.decode("utf-8", errors="replace")
