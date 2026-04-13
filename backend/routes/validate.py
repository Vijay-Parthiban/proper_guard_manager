from typing import Annotated

from fastapi import APIRouter, Depends, Header

from core.pipeline import ValidationPipeline
from deps import SessionDep, get_litellm, resolve_runtime_profile
from schemas.validation import (
    ContextValidateRequest,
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


@router.post("/input", response_model=ValidationResponse)
async def post_validate_input(
    body: InputValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    return await pipeline.validate_input(profile, body.text)


@router.post("/retrieval", response_model=RetrievalValidationResponse)
async def post_validate_retrieval(
    body: RetrievalValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> RetrievalValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    return await pipeline.validate_retrieval(profile, body.chunks)


@router.post("/context", response_model=ValidationResponse)
async def post_validate_context(
    body: ContextValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    return await pipeline.validate_context(profile, body.context_text)


@router.post("/output", response_model=ValidationResponse)
async def post_validate_output(
    body: OutputValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> ValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    return await pipeline.validate_output(
        profile,
        body.user_query,
        body.retrieved_context,
        body.llm_response,
    )


@router.post("/full", response_model=FullValidationResponse)
async def post_validate_full(
    body: FullValidateRequest,
    session: SessionDep,
    authorization: Annotated[str | None, Header()] = None,
    pipeline: ValidationPipeline = Depends(get_pipeline),
) -> FullValidationResponse:
    profile = await resolve_runtime_profile(body.profile_id, session, authorization)
    return await pipeline.validate_full(
        profile,
        body.user_query,
        body.chunks,
        body.context_text,
        body.llm_response,
    )
