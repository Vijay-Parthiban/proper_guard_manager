"""Register custom LangChain chat provider for NeMo (LiteLLM HTTP proxy)."""


def init(rails) -> None:
    from nemoguardrails.llm.providers.providers import register_chat_provider

    from services.nemoguardrails_litellm_chat import ProperlyLiteLLMChatModel

    register_chat_provider("properly_litellm", ProperlyLiteLLMChatModel)
