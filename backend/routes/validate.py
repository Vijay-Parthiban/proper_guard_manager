from typing import Annotated

from fastapi import APIRouter, Depends, Header, HTTPException

from core.endpoint_framework import get_endpoint_selection
from core.pipeline import ValidationPipeline
from deps import SessionDep, get_litellm, resolve_runtime_profile
from models.profile import Profile
from schemas.profile import ProfileConfig
from schemas.validation import (
    ContextValidateRequest,
    DocumentIngestValidateRequest,
    FullValidateRequest,
    FullValidationResponse,
    InputValidateRequest,
    OutputValidateRequest,
    RetrievalValidateRequest,
    RetrievalValidationResponse,
    ValidationResponse,
)

router = APIRouter(prefix="/validate", tags=["validate"])


def get_pipeline() -> ValidationPipeline:
    return ValidationPipeline(get_litellm())


def _require_endpoint_enabled(profile: Profile, endpoint_key: str) -> None:
    cfg = ProfileConfig.model_validate(profile.config)
    sel = get_endpoint_selection(cfg, endpoint_key)
    if not sel.enabled:
        raise HTTPException(
            status_code=403,
            detail=f"Validation endpoint '{endpoint_key}' is disabled for this profile.",
        )


@router.post("/input", response_model=ValidationResponse)
async def post_validate_input(
    body: InputValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "input")
    return await pipeline.validate_input(profile, body.text)


@router.post("/retrieval", response_model=RetrievalValidationResponse)
async def post_validate_retrieval(
    body: RetrievalValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> RetrievalValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "retrieval")
    return await pipeline.validate_retrieval(profile, body.chunks)


@router.post("/context", response_model=ValidationResponse)
async def post_validate_context(
    body: ContextValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "context")
    return await pipeline.validate_context(profile, body.context_text)


@router.post("/output", response_model=ValidationResponse)
async def post_validate_output(
    body: OutputValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "output")
    return await pipeline.validate_output(
        profile,
        body.user_query,
        body.retrieved_context,
        body.llm_response,
    )


@router.post("/document-ingestion", response_model=ValidationResponse)
async def post_validate_document_ingestion(
    body: DocumentIngestValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "document_ingestion")
    return await pipeline.validate_document_ingestion(profile, body)


@router.post("/ingestion-chunk", response_model=RetrievalValidationResponse)
async def post_validate_ingestion_chunk(
    body: RetrievalValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> RetrievalValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "ingestion_chunk")
    return await pipeline.validate_ingestion_chunk(profile, body.chunks)


@router.post("/full", response_model=FullValidationResponse)
async def post_validate_full(
    body: FullValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> FullValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    _require_endpoint_enabled(profile, "full")
    return await pipeline.validate_full(
        profile,
        body.user_query,
        body.chunks,
        body.context_text,
        body.llm_response,
    )
