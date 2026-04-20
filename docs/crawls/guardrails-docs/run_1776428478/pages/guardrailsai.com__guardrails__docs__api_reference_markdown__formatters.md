# Formatters - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/api_reference_markdown/formatters

Python
# Formatters
## BaseFormatter

```
class BaseFormatter(ABC)

```

A Formatter takes an LLM Callable and wraps the method into an abstract callable. Used to perform manipulations of the input or the output, like JSON constrained- decoding.
## JsonFormatter

```
class JsonFormatter(BaseFormatter)

```

A formatter that uses Jsonformer to ensure the shape of structured data for Hugging Face models.
[ Errors Previous ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors)[ Generics And Base Classes Next ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes)
[Powered by](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
