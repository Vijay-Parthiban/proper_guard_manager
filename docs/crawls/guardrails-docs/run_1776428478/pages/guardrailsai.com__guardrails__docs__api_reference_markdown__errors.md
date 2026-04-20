# Errors - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors

[Skip to main content](https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
Python
Errors
[Docs](https://guardrailsai.com/guardrails/docs)[Concepts](https://guardrailsai.com/guardrails/docs/concepts/guard)[Tutorials](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)[Integrations](https://guardrailsai.com/guardrails/docs/integrations/langchain)[API Reference](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)
  * [Blog](https://snowglobe.so/blog)
  * [Community](https://discord.gg/U9RKkZSBgx)
  * [Book Demo](https://cal.com/team/snowglobe/demo)


##### Python
  * [Actions](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)
  * [Errors](https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors)
  * [Formatters](https://guardrailsai.com/guardrails/docs/api_reference_markdown/formatters)
  * [Generics And Base Classes](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes)
  * [Guards](https://guardrailsai.com/guardrails/docs/api_reference_markdown/guards)
  * [History and Logs](https://guardrailsai.com/guardrails/docs/api_reference_markdown/history_and_logs)
  * [Helpers for LLM Interactions](https://guardrailsai.com/guardrails/docs/api_reference_markdown/llm_interaction)
  * [Types](https://guardrailsai.com/guardrails/docs/api_reference_markdown/types)
  * [Validation](https://guardrailsai.com/guardrails/docs/api_reference_markdown/validator)


  * [Guardrails CLI](https://guardrailsai.com/guardrails/docs/cli)


  * [Guardrails Server Rest API](https://guardrailsai.com/guardrails/docs/guardrails_server_api)


On this page
  * [ValidationError](https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors#validationerror)


Python
# Errors
## 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/errors#validationerror)
ValidationError

```
class ValidationError(Exception)

```

Top level validation error. This is thrown from the validation engine when a Validator has on_fail=OnFailActions.EXCEPTION set and validation fails. Inherits from Exception.
[ Actions Previous ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)[ Formatters Next ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/formatters)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
