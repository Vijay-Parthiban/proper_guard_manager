# Stream validated output - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/how-to-guides/enable_streaming

How-to guides
# Stream validated output
Learn how to stream validated output from LLMs using Guardrails
To stream validated output, pass the `stream=True` flag through the `guard` function. This will return a generator that yields `GuardResult` objects as they are processed.

```
from guardrails import Guard
import os

# Set your OpenAI API key
# os.environ['OPENAI_API_KEY'] = ""

guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gpt-3.5-turbo",
    stream=True
)

# Print the validated output as it is processed
for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

## Using validators with streaming
Using validators with streaming works the same way. Note that not all `on_fail` types are supported with streaming. See the full list in the [error remediation concepts doc](https://guardrailsai.com/guardrails/docs/concepts/error-remediation).

```
guardrails hub install hub://guardrails/profanity_free

```


```
from guardrails import Guard
from guardrails.hub import ProfanityFree
import os

# Set your OpenAI API key
# os.environ['OPENAI_API_KEY'] = ""

guard = Guard().use(ProfanityFree())

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gpt-3.5-turbo",
    stream=True
)

# Print the validated output as it is processed
for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

## Learn more
Read more about streaming in our concept docs:
  * [Streaming](https://guardrailsai.com/guardrails/docs/concepts/streaming)
  * [Async stream-validate LLM responses](https://guardrailsai.com/guardrails/docs/concepts/async-streaming)
  * [Streaming structured data](https://guardrailsai.com/guardrails/docs/concepts/streaming-structured-data)


[ Use supported LLMs Previous ](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)[ Generate structured data Next ](https://guardrailsai.com/guardrails/docs/how-to-guides/generate_structured_data)
[Powered by](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
