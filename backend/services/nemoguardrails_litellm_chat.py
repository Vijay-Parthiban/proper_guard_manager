"""LangChain chat model that delegates to LiteLLM HTTP proxy (OpenAI-compatible)."""

from __future__ import annotations

from typing import Any, List, Optional, Sequence

from langchain_core.callbacks import CallbackManagerForLLMRun
from langchain_core.language_models.chat_models import BaseChatModel
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from pydantic import Field

from services import nemo_llm_client_holder as _holder


def _message_to_openai_dict(msg: BaseMessage) -> dict[str, str]:
    role = "user"
    if isinstance(msg, SystemMessage):
        role = "system"
    elif isinstance(msg, AIMessage):
        role = "assistant"
    elif isinstance(msg, HumanMessage):
        role = "user"
    content = msg.content
    if isinstance(content, str):
        text = content
    else:
        text = str(content)
    return {"role": role, "content": text}


class ProperlyLiteLLMChatModel(BaseChatModel):
    """Registered with NeMo as engine `properly_litellm`. Uses profile-resolved model from holder."""

    model_name: str = Field(default="profile-resolved")
    temperature: float = 0.2
    max_tokens: int = 2048

    @property
    def _llm_type(self) -> str:
        return "properly_litellm"

    @property
    def _identifying_params(self) -> dict[str, Any]:
        return {"model_name": self.model_name, "temperature": self.temperature}

    def _generate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Optional[CallbackManagerForLLMRun] = None,
        **kwargs: Any,
    ) -> ChatResult:
        raise NotImplementedError("Use async NeMo paths only; sync generation is not supported")

    async def _agenerate(
        self,
        messages: List[BaseMessage],
        stop: Optional[List[str]] = None,
        run_manager: Optional[CallbackManagerForLLMRun] = None,
        **kwargs: Any,
    ) -> ChatResult:
        del stop, run_manager, kwargs
        client = _holder.get_litellm_client()
        model = _holder.get_resolved_model_id()
        oai_messages = [_message_to_openai_dict(m) for m in messages]
        raw = await client.chat_completion(
            model=model,
            messages=oai_messages,
            temperature=self.temperature,
            max_tokens=self.max_tokens,
        )
        text = client.extract_message_text(raw)
        gen = ChatGeneration(message=AIMessage(content=text))
        return ChatResult(generations=[gen])
