# Validators - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/concepts/validators

[Skip to main content](https://guardrailsai.com/guardrails/docs/concepts/validators#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
Validators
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
  * [How do Validators work?](https://guardrailsai.com/guardrails/docs/concepts/validators#how-do-validators-work)
  * [Runtime Metadata](https://guardrailsai.com/guardrails/docs/concepts/validators#runtime-metadata)
  * [Custom Validators](https://guardrailsai.com/guardrails/docs/concepts/validators#custom-validators)
  * [Submitting a Validator to the Hub](https://guardrailsai.com/guardrails/docs/concepts/validators#submitting-a-validator-to-the-hub)
  * [Creating a new validator using the hub CLI](https://guardrailsai.com/guardrails/docs/concepts/validators#creating-a-new-validator-using-the-hub-cli)
  * [Creating a new validator using the Validator-Template repository](https://guardrailsai.com/guardrails/docs/concepts/validators#creating-a-new-validator-using-the-validator-template-repository)
  * [Installing Validators](https://guardrailsai.com/guardrails/docs/concepts/validators#installing-validators)
  * [Guardrails Hub](https://guardrailsai.com/guardrails/docs/concepts/validators#guardrails-hub)
  * [Using CLI](https://guardrailsai.com/guardrails/docs/concepts/validators#using-cli)
  * [In Code Installs](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs)
  * [In Code Installs - Pattern A](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs-pattern-a)
  * [In Code Installs - Pattern B](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs-pattern-b)


# Validators
Validators are how we apply quality controls to the outputs of LLMs. They specify the criteria to measure whether an output is valid, as well as what actions to take when an output does not meet those criteria.
## 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#how-do-validators-work)
How do Validators work?
Each validator is a method that encodes some criteria, and checks if a given value meets that criteria.
  * If the value passes the criteria defined, the validator returns `PassResult`. In most cases this means returning that value unchanged. In very few advanced cases, there may be a a value override (the specific validator will document this).
  * If the value does not pass the criteria, a `FailResult` is returned. In this case, the validator applies the user-configured `on_fail` policies (see [On-Fail Policies](https://guardrailsai.com/guardrails/concepts/validator_on_fail_actions)).


## 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#runtime-metadata)
Runtime Metadata
Occasionally, validators need additional metadata that is only available during runtime. Metadata could be data generated during the execution of a validator (_important if you’re writing your own validators_), or could just be a container for runtime arguments. As an example, the `ExtractedSummarySentencesMatch` validator accepts a `filepaths` property in the metadata dictionary to specify what source files to compare the summary against to ensure similarity. Unlike arguments which are specified at validator initialization, metadata is specified when calling `guard.validate` or `guard.__call__` (this is the `guard()` function).

```
guard = Guard.for_rail("my_railspec.rail")

outcome = guard(
    llm_api=openai.chat.completions.create,
    model="gpt-3.5-turbo",
    num_reasks=3,
    metadata={
        "filepaths": [
            "./my_data/article1.txt",
            "./my_data/article2.txt",
        ]
    }
)

```

If multiple validators require metadata, create a single metadata dictionary that contains the metadata keys for each validator. In the example below, both the `Provenance_LLM` and `DetectPII` validators require metadata.

```
from guardrails import Guard
from guardrails.hub import DetectPII, ProvenanceLLM

from sentence_transformers import SentenceTransformer


# Setup Guard with multiple validators
guard = Guard().use(
    ProvenanceLLM(validation_method="sentence"),
    DetectPII()
)

# Setup metadata for provenance validator
sources = [
    "The sun is a star.",
    "The sun rises in the east and sets in the west."
]
model = SentenceTransformer('paraphrase-MiniLM-L6-v2')

def embed_function(sources: list[str]) -> np.array:
    return model.encode(sources)

# Setup metadata for PII validator
pii_entities = ["EMAIL_ADDRESS", "PHONE_NUMBER"]

# Create a single metadata dictionary containing metadata keys for each validator
metadata = {
    'pii_entities': pii_entities,
    'sources': sources,
    'embed_function': embed_function
}

# Pass the metadata to the guard.validate method
guard.validate("some text", metadata=metadata)

```

## 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#custom-validators)
Custom Validators
Custom validators can extend the ability of Guardrails beyond the hub. Documentation for them can be found [here](https://guardrailsai.com/guardrails/docs/how-to-guides/custom_validators).
## 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#submitting-a-validator-to-the-hub)
Submitting a Validator to the Hub
There are two ways to create a new validator and submit it to the Hub.
  1. For lightweight validators, use the `hub` CLI to create a new validator and submit it to the Hub.
  2. For more complex validators, clone the Validator-Template repository and register the validator via the Guardrails Hub website.


### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#creating-a-new-validator-using-the-hub-cli)
Creating a new validator using the `hub` CLI
The `hub` CLI provides a simple way to create a new validator and submit it to the Hub. The `hub` CLI will create a new validator in the current directory and submit it to the Hub. To create a new validator using the `hub` CLI, run the following command:

```
guardrails hub create-validator my_validator

```

This will create a new file called `my_validator.py` in the current directory. The file will contain a template and instructions for creating a new validator.

```
guardrails hub submit my_validator

```

### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#creating-a-new-validator-using-the-validator-template-repository)
**Creating a new validator using the Validator-Template repository**
For more complex validators, you can clone the [Validator-Template repository](https://github.com/guardrails-ai/validator-template) and register the validator via a Google Form on the Guardrails Hub website.

```
git clone git@github.com:guardrails-ai/validator-template.git

```

Once the repository is cloned and the validator is created, you can register the validator via this [Google Form](https://forms.gle/N6UaE9611niuMxZj7).
## 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#installing-validators)
Installing Validators
### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#guardrails-hub)
**Guardrails Hub**
Validators can be combined together into Input and Output Guards that intercept the inputs and outputs of LLMs. There are a large collection of Validators which can be found at the [Guardrails Hub](https://guardrailsai.com/hub). ![Guardrails Hub](https://mintcdn.com/snowglobe/Lrvy9seqWpzgbdOr/images/guardrails_hub.gif?s=dcd1874f1a48abd78f314dfcd0e0621d) Once you have found a Validator on the hub, you can click on the Validator `README` to find the install link.
### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#using-cli)
**Using CLI**
You can install a validator using the Guardrails CLI. For example the [Toxic Language](https://guardrailsai.com/hub/validator/guardrails/toxic_language) validator can be installed with:

```
guardrails hub install hub://guardrails/toxic_language

```

> This will not download local models if you opted into remote inferencing during `guardrails configure`
> If you want to control if associated models are downloaded or not you can use the `--install-local-models` or `--no-install-local-models` flags respectively during `guardrails hub install`
After installing the validator with the CLI you can start to use the validator in your guards:

```
from guardrails.hub import ToxicLanguage
from guardrails import Guard

guard = Guard().use(
    ToxicLanguage, threshold=0.5, validation_method="sentence", on_fail="exception"
)

guard.validate("My landlord is an asshole!") 

```

### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs)
**In Code Installs**
You can also install validators using the Guardrails SDK which simplifies development particularly when using Jupyter Notebooks.

```
from guardrails import install

install(
    "hub://guardrails/toxic_language",
    install_local_models=True, # defaults to `None` - which will not download local models if you opted into remote inferencing.
    quiet=False # defaults to `True`
)

```

### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs-pattern-a)
**In Code Installs - Pattern A**
After an `install` invocation you can import a validator as you typically would:

```
from guardrails import install

install("hub://guardrails/toxic_language")

from guardrails.hub import ToxicLanguage

guard = Guard().use(
    ToxicLanguage, threshold=0.5, validation_method="sentence", on_fail="exception"
)

guard.validate("My landlord is an asshole!") 

```

### 
[​](https://guardrailsai.com/guardrails/docs/concepts/validators#in-code-installs-pattern-b)
**In Code Installs - Pattern B**
You can also extract the validator directly from the installed module as follows:

```
from guardrails import install

ToxicLanguage = install("hub://guardrails/toxic_language").ToxicLanguage

guard = Guard().use(
    ToxicLanguage, threshold=0.5, validation_method="sentence", on_fail="exception"
)

guard.validate("My landlord is an asshole!") 

```

Note: Invoking the `install` SDK always installs the validator module so it’s recommended for the install to be in a separate code block when using Notebooks.
[ The Guard Previous ](https://guardrailsai.com/guardrails/docs/concepts/guard)[ Validator OnFail Actions Next ](https://guardrailsai.com/guardrails/docs/concepts/validator_on_fail_actions)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
