import json
import re

from services.litellm_service import LiteLLMClient


async def llm_json_judge(
    client: LiteLLMClient,
    model: str | None,
    system: str,
    user: str,
    *,
    default: dict | None = None,
) -> dict:
    if not model:
        return default if default is not None else {"pass": True, "score": 0.0, "detail": "no model configured"}
    messages = [
        {"role": "system", "content": system},
        {"role": "user", "content": user},
    ]
    comp = await client.chat_completion(model=model, messages=messages, max_tokens=400)
    text = client.extract_message_text(comp)
    m = re.search(r"\{[\s\S]*\}", text)
    if not m:
        return default if default is not None else {"pass": True, "score": 0.0, "detail": text[:500]}
    try:
        return json.loads(m.group(0))
    except json.JSONDecodeError:
        return default if default is not None else {"pass": True, "score": 0.0, "detail": text[:500]}
