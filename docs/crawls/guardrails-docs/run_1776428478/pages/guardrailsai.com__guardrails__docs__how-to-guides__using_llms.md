# Use supported LLMs - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms

[Skip to main content](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
How-to guides
Use supported LLMs
[Docs](https://guardrailsai.com/guardrails/docs)[Concepts](https://guardrailsai.com/guardrails/docs/concepts/guard)[Tutorials](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)[Integrations](https://guardrailsai.com/guardrails/docs/integrations/langchain)[API Reference](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)
  * [Blog](https://snowglobe.so/blog)
  * [Community](https://discord.gg/U9RKkZSBgx)
  * [Book Demo](https://cal.com/team/snowglobe/demo)


##### How-to guides
  * [Use supported LLMs](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)
  * [Stream validated output](https://guardrailsai.com/guardrails/docs/how-to-guides/enable_streaming)
  * [Generate structured data](https://guardrailsai.com/guardrails/docs/how-to-guides/generate_structured_data)
  * [Custom validators](https://guardrailsai.com/guardrails/docs/how-to-guides/custom_validators)
  * [Use on_fail actions](https://guardrailsai.com/guardrails/docs/how-to-guides/use_on_fail_actions)
  * [Host remote validator models](https://guardrailsai.com/guardrails/docs/how-to-guides/hosting_validator_models)
  * [Hosting Guardrails with Docker](https://guardrailsai.com/guardrails/docs/how-to-guides/hosting_with_docker)
  * [Continuous integration and deployment - AWS](https://guardrailsai.com/guardrails/docs/how-to-guides/continuous_integration_continuous_deployment)


##### Sample apps
  * [Chatbot](https://guardrailsai.com/guardrails/docs/sample_apps/chatbot)
  * [Summarizer](https://guardrailsai.com/guardrails/docs/sample_apps/summarizer)


On this page
  * [OpenAI](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#openai)
  * [Basic usage](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage)
  * [Streaming](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming)
  * [Tools/Function calling](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#tools%2Ffunction-calling)
  * [Anthropic](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#anthropic)
  * [Basic usage](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-2)
  * [Streaming](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-2)
  * [Azure OpenAI](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#azure-openai)
  * [Basic usage](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-3)
  * [Streaming](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-3)
  * [Tools/Function calling](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#tools%2Ffunction-calling-2)
  * [Gemini](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#gemini)
  * [Basic usage](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-4)
  * [Streaming](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-4)
  * [Databricks](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#databricks)
  * [Basic usage](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-5)
  * [Streaming](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-5)
  * [Other LLMs](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#other-llms)
  * [Custom LLM wrappers](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#custom-llm-wrappers)


How-to guides
# Use supported LLMs
Learn how to use Guardrails with 100+ supported LLMs
Guardrails has support for 100+ LLMs through its integration with LiteLLM. This integration allows the Guardrails call API to use the same clean interface that LiteLLM and OpenAI use. To interact with a model, set the desired LLM API KEY and specify the model with the `model` property.
## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#openai)
OpenAI
### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage)
Basic usage

```
from guardrails import Guard
import os

os.environ["OPENAI_API_KEY"] = "YOUR_OPEN_AI_API_KEY"

guard = Guard()

result = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gpt-4o",
)

print(f"{result.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming)
Streaming

```
from guardrails import Guard
import os

os.environ["OPENAI_API_KEY"] = "YOUR_OPEN_AI_API_KEY"

guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gpt-4o",
    stream=True,
)

for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#tools/function-calling)
Tools/Function calling

```
from pydantic import BaseModel, Field
from typing import List
from guardrails import Guard
import os

os.environ["OPENAI_API_KEY"] = "YOUR_OPEN_AI_API_KEY"

class Fruit(BaseModel):
    name: str
    color: str

class Basket(BaseModel):
    fruits: List[Fruit]
    
guard = Guard.for_pydantic(Basket)

result = guard(
    messages=[{"role":"user", "content":"Generate a basket of 5 fruits"}],
    model="gpt-4o",
    tools=guard.json_function_calling_tool([]),
    tool_choice="required",
)

print(f"{result.validated_output}")

```

## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#anthropic)
Anthropic
### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-2)
Basic usage

```
from guardrails import Guard
import os

guard = Guard()

os.environ["ANTHROPIC_API_KEY"] = "your-api-key"

result = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="claude-3-opus-20240229"
)

print(f"{result.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-2)
Streaming

```
from guardrails import Guard
import os

os.environ["ANTHROPIC_API_KEY"] = "your-api-key"

guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="claude-3-opus-20240229",
    stream=True,
)

for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#azure-openai)
Azure OpenAI
### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-3)
Basic usage

```
from guardrails import Guard
import os

os.environ["AZURE_API_KEY"] = "" # "my-azure-api-key"
os.environ["AZURE_API_BASE"] = "" # "https://example-endpoint.openai.azure.com"
os.environ["AZURE_API_VERSION"] = "" # "2023-05-15"

guard = Guard()

result = guard(
    model="azure/<your_deployment_name>",
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
)

print(f"{result.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-3)
Streaming

```
from guardrails import Guard
import os

os.environ["AZURE_API_KEY"] = "" # "my-azure-api-key"
os.environ["AZURE_API_BASE"] = "" # "https://example-endpoint.openai.azure.com"
os.environ["AZURE_API_VERSION"] = "" # "2023-05-15"

guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="azure/<your_deployment_name>", 
    stream=True
)

for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#tools/function-calling-2)
Tools/Function calling

```
from pydantic import BaseModel, Field
from typing import List
from guardrails import Guard
import os

os.environ["AZURE_API_KEY"] = "" # "my-azure-api-key"
os.environ["AZURE_API_BASE"] = "" # "https://example-endpoint.openai.azure.com"
os.environ["AZURE_API_VERSION"] = "" # "2023-05-15"

class Fruit(BaseModel):
    name: str
    color: str

class Basket(BaseModel):
    fruits: List[Fruit]
    
guard = Guard.for_pydantic(Basket)

result = guard(
    messages=[{"role":"user", "content":"Generate a basket of 5 fruits"}],
    model="azure/<your_deployment_name>", 
    tools=guard.add_json_function_calling_tool([]),
    tool_choice="required",
)

print(f"{result.validated_output}")

```

## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#gemini)
Gemini
### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-4)
Basic usage

```
from guardrails import Guard
import os

os.environ['GEMINI_API_KEY'] = ""
guard = Guard()

result = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gemini/gemini-pro"
)

print(f"{result.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-4)
Streaming

```
from guardrails import Guard
import os

os.environ['GEMINI_API_KEY'] = ""
guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="gemini/gemini-pro",
    stream=True
)

for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#databricks)
Databricks
### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#basic-usage-5)
Basic usage

```
from guardrails import Guard
import os

os.environ["DATABRICKS_API_KEY"] = "" # your databricks key
os.environ["DATABRICKS_API_BASE"] = "" # e.g.: https://abc-123ab12a-1234.cloud.databricks.com

guard = Guard()

result = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="databricks/databricks-dbrx-instruct",
)

print(f"{result.validated_output}")

```

### 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#streaming-5)
Streaming

```
from guardrails import Guard
import os

os.environ["DATABRICKS_API_KEY"] = "" # your databricks key
os.environ["DATABRICKS_API_BASE"] = "" # e.g.: https://abc-123ab12a-1234.cloud.databricks.com

guard = Guard()

stream_chunk_generator = guard(
    messages=[{"role":"user", "content":"How many moons does Jupiter have?"}],
    model="databricks/databricks-dbrx-instruct",
    stream=True,
)

for chunk in stream_chunk_generator:
    print(f"{chunk.validated_output}")

```

## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#other-llms)
Other LLMs
Over 100 LLMs are supported through our LiteLLM integration, including:
  * Anthropic
  * AWS Bedrock
  * Anyscale
  * Huggingface
  * Mistral
  * Predibase
  * Fireworks

Find your LLM in [LiteLLM’s documentation](https://docs.litellm.ai/docs/providers). Then, follow those same steps and set the same environment variables they guide you to use, but invoke a `Guard` object instead of the litellm object. Guardrails will wire through the arguments to litellm, run the Guarding process, and return a validated outcome.
## 
[​](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms#custom-llm-wrappers)
Custom LLM wrappers
If you’re using an LLM that isn’t natively supported by Guardrails and you don’t want to use LiteLLM, you can build a custom LLM API wrapper. Create a function that accepts a positional argument for the prompt as a string and any other arguments as keyword args. The function should return the output of the LLM API as a string. Install ProfanityFree from hub:

```
guardrails hub install hub://guardrails/profanity_free

```


```
from guardrails import Guard
from guardrails.hub import ProfanityFree

# Create a Guard class
guard = Guard().use(ProfanityFree())

# Function that takes the prompt as a string and returns the LLM output as string
def my_llm_api(
    *,
    **kwargs
) -> str:
    """Custom LLM API wrapper.

    At least one of messages should be provided.

    Args:
        **kwargs: Any additional arguments to be passed to the LLM API

    Returns:
        str: The output of the LLM API
    """
    messages = kwargs.pop("messages", [])
    updated_messages = some_message_processing(messages)
    # Call your LLM API here
    # What you pass to the llm will depend on what arguments it accepts.
    llm_output = some_llm(updated_messages, **kwargs)

    return llm_output

# Wrap your LLM API call
validated_response = guard(
    my_llm_api,
    messages=[{"role":"user","content":"Can you generate a list of 10 things that are not food?"}],
    **kwargs,
)

```

[ Stream validated output Next ](https://guardrailsai.com/guardrails/docs/how-to-guides/enable_streaming)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
