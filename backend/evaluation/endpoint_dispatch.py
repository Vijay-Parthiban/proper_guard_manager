"""Map each ``endpoint_framework`` route key to the corresponding ``ValidationPipeline`` call."""

from __future__ import annotations

import base64

from core.pipeline import ValidationPipeline
from models.profile import Profile
from schemas.validation import ChunkItem, DocumentIngestValidateRequest

# Routes that apply ``narrow_for_input_stages`` / input-style checks on plain text.
INPUT_EVAL_ROUTE_KEYS: tuple[str, ...] = (
    "input",
    "retrieval",
    "ingestion_chunk",
    "context",
    "full",
    "document_ingestion",
)

# Routes that apply output scanners / validators to the sample as model text.
OUTPUT_EVAL_ROUTE_KEYS: tuple[str, ...] = ("output", "full")


async def validate_sample_for_route(
    pipeline: ValidationPipeline,
    profile: Profile,
    text: str,
    route_key: str,
    *,
    job_stage: str,
) -> tuple[bool, float]:
    """Return (allowed, latency_ms) for one dataset row on one HTTP route."""
    if job_stage == "input":
        if route_key == "input":
            r = await pipeline.validate_input(profile, text, http_endpoint="input")
            return r.allowed, r.latency_ms
        if route_key == "retrieval":
            r = await pipeline.validate_retrieval(profile, [ChunkItem(text=text)], http_endpoint="retrieval")
            return r.allowed, r.latency_ms
        if route_key == "ingestion_chunk":
            r = await pipeline.validate_retrieval(profile, [ChunkItem(text=text)], http_endpoint="ingestion_chunk")
            return r.allowed, r.latency_ms
        if route_key == "context":
            r = await pipeline.validate_context(profile, text, http_endpoint="context")
            return r.allowed, r.latency_ms
        if route_key == "full":
            r = await pipeline.validate_input(profile, text, http_endpoint="full")
            return r.allowed, r.latency_ms
        if route_key == "document_ingestion":
            b64 = base64.standard_b64encode(text.encode("utf-8")).decode("ascii")
            r = await pipeline.validate_document_ingestion(
                profile,
                DocumentIngestValidateRequest(
                    profile_id=profile.id,
                    filename="eval-sample.txt",
                    mime_type="text/plain",
                    content_base64=b64,
                ),
            )
            return r.allowed, r.latency_ms
        raise ValueError(f"Unknown input-stage route {route_key!r}")

    if job_stage == "output":
        if route_key == "output":
            r = await pipeline.validate_output(profile, text, "", text, http_endpoint="output")
            return r.allowed, r.latency_ms
        if route_key == "full":
            r = await pipeline.validate_output(profile, text, "", text, http_endpoint="full")
            return r.allowed, r.latency_ms
        raise ValueError(f"Unknown output-stage route {route_key!r}")

    raise ValueError(f"Unknown job stage {job_stage!r}")
