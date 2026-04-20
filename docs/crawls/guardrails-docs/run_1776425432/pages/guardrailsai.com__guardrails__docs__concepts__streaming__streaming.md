# Streaming - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming

[Skip to main content](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
Streaming
Streaming
[Docs](https://guardrailsai.com/guardrails/docs)[Concepts](https://guardrailsai.com/guardrails/docs/concepts/guard)[Tutorials](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)[Integrations](https://guardrailsai.com/guardrails/docs/integrations/langchain)[API Reference](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)
  * [Blog](https://snowglobe.so/blog)
  * [Community](https://discord.gg/U9RKkZSBgx)
  * [Book Demo](https://cal.com/team/snowglobe/demo)


  * [The Guard](https://guardrailsai.com/guardrails/docs/concepts/guard)


  * [Validators](https://guardrailsai.com/guardrails/docs/concepts/validators)


  * [Validator OnFail Actions](https://guardrailsai.com/guardrails/docs/concepts/validator_on_fail_actions)


  * [Guardrails Hub](https://guardrailsai.com/guardrails/docs/concepts/hub)


  * [Performance](https://guardrailsai.com/guardrails/docs/concepts/performance)


  * [Deploying Guardrails](https://guardrailsai.com/guardrails/docs/concepts/deploying)


  * [Remote Validation Inference](https://guardrailsai.com/guardrails/docs/concepts/remote_validation_inference)


##### Streaming
  * [Streaming](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming)
  * [Async stream-validate LLM responses](https://guardrailsai.com/guardrails/docs/concepts/streaming/async_streaming)
  * [Streaming Structured Data](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming_structured_data)
  * [Handling Fix Results for Streaming in Guardrails](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming_fixes)


  * [Concurrency](https://guardrailsai.com/guardrails/docs/concepts/concurrency)


  * [Logs and History](https://guardrailsai.com/guardrails/docs/concepts/logs)


  * [Telemetry](https://guardrailsai.com/guardrails/docs/concepts/telemetry)


  * [Error and Remediation](https://guardrailsai.com/guardrails/docs/concepts/error_remediation)


On this page
  * [Async Streaming](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming#async-streaming)


Streaming
# Streaming
In production systems with user interaction, streaming output from LLMs greatly improves the user experience. Streaming allows you to build real-time systems that minimize the time to first token (TTFT) rather than waiting for the entire document to be completed before progessing. Guardrails natively supports validation for streaming output, supporting both synchronous and asynchronous approaches.

```
from rich import print
import guardrails as gd
from IPython.display import clear_output
import time

```

Streaming with a guard class can be done by setting the ‘stream’ parameter to ‘True’

```
from guardrails.hub import CompetitorCheck
prompt = "Tell me about the Apple Iphone"
guard = gd.Guard().use(CompetitorCheck, ["Apple"])

```


```
fragment_generator = guard(
    model="gpt-4o",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Tell me about LLM streaming APIs."},
    ],
    max_tokens=1024,
    temperature=0,
    stream=True,
)

for op in fragment_generator:
    clear_output(wait=True)
    print(op)
    time.sleep(0.5)

```


```
ValidationOutcome(
    call_id='14148119808',
    raw_llm_output='.',
    validation_summaries=[],
    validated_output='.',
    reask=None,
    validation_passed=True,
    error=None
)

```

With streaming, not only do chunks from the LLM arrive as they are generated, but validation results can stream in real time as well. To do this, validators specify a chunk strategy. By default, validators wait until they have accumulated a sentence’s worth of content from the LLM before running validation. Once they’ve run validation, they emit that result in real time. In practice, this means that you do not have to wait until the LLM has finished outputting tokens to access validation results, which helps you create smoother and faster user experiences. It also means that validation can run only on individual sentences, instead of the entire accumulated response, which helps save on costs for validators that require expensive inference. To access these validation results, use the error_spans_in_output helper method on Guard. This will provide an up to date list of all ranges of text in the output so far that have failed validation.

```
error_spans = guard.error_spans_in_output()

```

## 
[​](https://guardrailsai.com/guardrails/docs/concepts/streaming/streaming#async-streaming)
Async Streaming
In cases where concurrent network calls are happening (many LLM calls!) it may be beneficial to use an asynchronous LLM client. Guardrails also natively supports asynchronous streaming calls. Learn more about async streaming [here](https://guardrailsai.com/guardrails/concepts/streaming/async_streaming).

```
guard = gd.Guard()

fragment_generator = await guard(
    model="gpt-3.5-turbo",
    messages=[
        {"role": "system", "content": "You are a helpful assistant."},
        {"role": "user", "content": "Tell me about the streaming API of guardrails."},
    ],
    max_tokens=1024,
    temperature=0,
    stream=True,
)

async for op in fragment_generator:
    clear_output(wait=True)
    print(op)
    time.sleep(0.5)

```

[ Remote Validation Inference Previous ](https://guardrailsai.com/guardrails/docs/concepts/remote_validation_inference)[ Async stream-validate LLM responses Next ](https://guardrailsai.com/guardrails/docs/concepts/streaming/async_streaming)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
