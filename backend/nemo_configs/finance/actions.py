"""NeMo custom actions — thin wrapper; logic lives in providers.nemo_colang_actions."""

from __future__ import annotations

from typing import Any, Optional

from nemoguardrails.actions.actions import action

from providers.nemo_colang_actions import (
    run_proper_context_pipeline,
    run_proper_input_pipeline,
    run_proper_output_pipeline,
    run_proper_retrieval_pipeline,
)


@action(name="ProperInputPipelineAction", execute_async=True)
async def proper_input_pipeline_action(context: Optional[dict] = None, **kwargs: Any) -> bool:
    del kwargs
    return await run_proper_input_pipeline(context)


@action(name="ProperRetrievalPipelineAction", execute_async=True)
async def proper_retrieval_pipeline_action(context: Optional[dict] = None, **kwargs: Any) -> bool:
    del kwargs
    return await run_proper_retrieval_pipeline(context)


@action(name="ProperContextPipelineAction", execute_async=True)
async def proper_context_pipeline_action(context: Optional[dict] = None, **kwargs: Any) -> bool:
    del kwargs
    return await run_proper_context_pipeline(context)


@action(name="ProperOutputPipelineAction", execute_async=True)
async def proper_output_pipeline_action(context: Optional[dict] = None, **kwargs: Any) -> bool:
    del kwargs
    return await run_proper_output_pipeline(context)
