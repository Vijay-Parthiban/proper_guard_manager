# In-Application - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/getting_started/quickstart

[Skip to main content](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
Quickstart
In-Application
[Docs](https://guardrailsai.com/guardrails/docs)[Concepts](https://guardrailsai.com/guardrails/docs/concepts/guard)[Tutorials](https://guardrailsai.com/guardrails/docs/how-to-guides/using_llms)[Integrations](https://guardrailsai.com/guardrails/docs/integrations/langchain)[API Reference](https://guardrailsai.com/guardrails/docs/api_reference_markdown/actions)
  * [Blog](https://snowglobe.so/blog)
  * [Community](https://discord.gg/U9RKkZSBgx)
  * [Book Demo](https://cal.com/team/snowglobe/demo)


##### Getting started
  * [Introduction](https://guardrailsai.com/guardrails/docs)
  * Quickstart
    * [Guardrails Server](https://guardrailsai.com/guardrails/docs/quickstart/guardrails_server)
    * [In-Application](https://guardrailsai.com/guardrails/docs/getting_started/quickstart)
  * [Why use Guardrails AI?](https://guardrailsai.com/guardrails/docs/why-use-guardrails)
  * FAQs, Help & Other


On this page
  * [Introduction](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#introduction)
  * [Installation](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#installation)
  * [Download Guardrails (required)](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#download-guardrails-required)
  * [Generate an API key (required)](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#generate-an-api-key-required)
  * [Configure the Guardrails CLI (required)](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#configure-the-guardrails-cli-required)
  * [Install a validator from the Guardrails Hub](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-a-validator-from-the-guardrails-hub)
  * [Usage](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#usage)
  * [Create a Guard with an installed validator](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#create-a-guard-with-an-installed-validator)
  * [Run multiple validators within a Guard](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#run-multiple-validators-within-a-guard)
  * [Structured data generation and validation](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#structured-data-generation-and-validation)
  * [Advanced installation instructions](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#advanced-installation-instructions)
  * [Install the Javascript library](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-the-javascript-library)
  * [Install specific version](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-specific-version)
  * [Install from GitHub](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-from-github)


Quickstart
# In-Application
Get started with Guardrails AI embedded in your application
## 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#introduction)
Introduction
Guardrails is a framework that validates and structures data from language models. These validations range simple checks like regex matching to more complex checks like competitor analysis. Guardrails can be used with any language model.
## 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#installation)
Installation
### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#download-guardrails-required)
Download Guardrails (required)
First, install Guardrails for your desired language:

```
pip install guardrails-ai

```

### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#generate-an-api-key-required)
Generate an API key (required)
Next, get a free API key from [Guardrails Hub](https://guardrailsai.com/hub). Copy and keep track of this API key because you’ll use it in the next step to configure the CLI.
### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#configure-the-guardrails-cli-required)
Configure the Guardrails CLI (required)
Configure the Guardrails CLI with the command:

```
guardrails configure

```

The configuration process will ask you three questions:
  1. Whether you want to enable metrics reporting.
  2. Whether you want to use our hosted remote inference endpoints for validators that utilize large ML models.
  3. To enter the API key you generated in the previous step. This is required in order to install validators in the next step.


### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-a-validator-from-the-guardrails-hub)
Install a validator from the Guardrails Hub
In order to perform any validation on LLM output with Guardrails, you will need to install an appropriate validator for your use case from the [Guardrails Hub](https://guardrailsai.com/hub). Each validator has a unique and identifying Hub URI that can be used in the Guardrails CLI to install it into your current environment. You can find the exact install command for a validator on it’s details page in the [Guardrails Hub](https://guardrailsai.com/hub). For example, the [Detect PII](https://guardrailsai.com/hub/validator/guardrails/detect_pii) validator can be installed via:

```
guardrails hub install hub://guardrails/detect_pii

```

## 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#usage)
Usage
### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#create-a-guard-with-an-installed-validator)
Create a Guard with an installed validator
First, install the validator you want to use from the Guardrails Hub:

```
guardrails hub install hub://guardrails/regex_match --quiet

```

Next, you can import this validator from the `guardrails.hub` module and use it to construct a Guard.

```
# Import Guard and Validator
from guardrails.hub import RegexMatch
from guardrails import Guard

# Initialize the Guard with
guard = Guard().use(
    RegexMatch(regex="^[A-Z][a-z]*$")
)

print(guard.parse("Caesar").validation_passed)  # Guardrail Passes
print(
    guard.parse("Caesar Salad")
    .validation_passed
)  # Guardrail Fails

```

### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#run-multiple-validators-within-a-guard)
Run multiple validators within a Guard
First, install the necessary validators from Guardrails Hub.

```
guardrails hub install hub://guardrails/regex_match hub://guardrails/valid_length --quiet

```

Then, create a Guard from the installed validators.

```
from guardrails.hub import RegexMatch, ValidLength
from guardrails import Guard

guard = Guard().use(
    RegexMatch(regex="^[A-Z][a-z]*$"),
    ValidLength(min=1, max=12)
)

print(guard.parse("Caesar").validation_passed)  # Guardrail Passes
print(
    guard.parse("Caesar Salad")
    .validation_passed
)  # Guardrail Fails due to regex match
print(
    guard.parse("Caesarisagreatleader")
    .validation_passed
)  # Guardrail Fails due to length

```

## 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#structured-data-generation-and-validation)
Structured data generation and validation
Now, let’s go through an example where we ask an LLM to generate fake pet names.
  1. Create a Pydantic BaseModel that represents the structure of the output we want.



```
from pydantic import BaseModel, Field

class Pet(BaseModel):
    pet_type: str = Field(description="Species of pet")
    name: str = Field(description="a unique pet name")

```

  1. Create a Guard from the `Pet` class. The Guard can be used to call the LLM in a manner so that the output is formatted to the `Pet` class. Under the hood, this is done by either of two methods:

(1) Function calling: For LLMs that support function calling, we generate structured data using the function call syntax. (2) Prompt optimization: For LLMs that don’t support function calling, we add the schema of the expected output to the prompt so that the LLM can generate structured data.

```
from guardrails import Guard

prompt = """
What kind of pet should I get and what should I name it?
${gr.complete_json_suffix_v2}
"""
guard = Guard.for_pydantic(output_class=Pet)

res = guard(
    model="gpt-3.5-turbo",
    messages=[{
        "role": "user",
        "content": prompt
    }]
)

print(f"{res.validated_output}")

```

This prints:

```
{
    "pet_type": "dog",
    "name": "Buddy"
}

```

## 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#advanced-installation-instructions)
Advanced installation instructions
### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-the-javascript-library)
Install the Javascript library
The Javascript library works via an I/O bridge to run the underlying Python library. You must have Python 3.10 or greater installed on your system to use the Javascript library.

```
npm i @guardrails-ai/core

```

### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-specific-version)
Install specific version
  * Python
  * JavaScript


To install a specific version in Python, run:

```
# pip install guardrails-ai==[version-number]
# Example:
pip install guardrails-ai==0.5.0a13

```

To install a pre-release version with Javascript, install it with the intended semantic version.
### 
[​](https://guardrailsai.com/guardrails/docs/getting_started/quickstart#install-from-github)
Install from GitHub
Installing directly from GitHub is useful when a release has not yet been cut with the changes pushed to a branch that you need. Non-released versions may include breaking changes, and may not yet have full test coverage. We recommend using a released version whenever possible.
  * Python
  * JavaScript



```
# pip install git+https://github.com/guardrails-ai/guardrails.git@[branch/commit/tag]
# Example:
pip install git+https://github.com/guardrails-ai/guardrails.git@main

```


```
npm i git+https://github.com/guardrails-ai/guardrails-js.git

```

[ Guardrails Server Previous ](https://guardrailsai.com/guardrails/docs/quickstart/guardrails_server)[ Why use Guardrails AI? Next ](https://guardrailsai.com/guardrails/docs/why-use-guardrails)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
