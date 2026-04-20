# Generics And Base Classes - Guardrails AI

URL: https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes

[Skip to main content](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#content-area)
[Guardrails AI home pageGuardrails AI](https://guardrailsai.com/)Guardrails
Search...
Ctrl KAsk AI
Search...
Navigation
Python
Generics And Base Classes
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
  * [ArbitraryModel](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#arbitrarymodel)
  * [Stack](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#stack)
  * [__init__](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#__init__)
  * [empty](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#empty)
  * [peek](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#peek)
  * [pop](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#pop)
  * [push](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#push)
  * [search](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#search)
  * [at](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#at)
  * [copy](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#copy)
  * [first](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#first)
  * [last](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#last)
  * [bottom](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#bottom)
  * [top](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#top)
  * [length](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#length)


Python
# Generics And Base Classes
## 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#arbitrarymodel)
ArbitraryModel

```
class ArbitraryModel(BaseModel)

```

Empty Pydantic model with a config that allows arbitrary types.
## 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#stack)
Stack

```
class Stack(List[T])

```

### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#__init__)
__init__

```
def __init__(
    *args,
    max_length: Optional[int] = None
)

```

Creates a new Stack with an optional maximum length.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#empty)
empty

```
def empty() -> bool

```

Tests if this stack is empty.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#peek)
peek

```
def peek() -> Optional[T]

```

Looks at the object at the top (last/most recently added) of this stack without removing it from the stack.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#pop)
pop

```
def pop() -> Optional[T]

```

Removes the object at the top of this stack and returns that object as the value of this function.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#push)
push

```
def push(item: T) -> None

```

Pushes an item onto the top of this stack. Proxy of List.append Limits Stack Length to _max_length entries
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#search)
search

```
def search(x: T) -> Optional[int]

```

Returns the 0-based position of the last item whose value is equal to x on this stack. We deviate from the typical 1-based position used by Stack classes (i.e. Java) because most python users (and developers in general) are accustomed to 0-based indexing.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#at)
at

```
def at(index: int, default: Optional[T] = None) -> Optional[T]

```

Returns the item located at the index. If the index does not exist in the stack (Overflow or Underflow), None is returned instead.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#copy)
copy

```
def copy() -> "Stack[T]"

```

Returns a copy of the current Stack.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#first)
first

```
@property
def first() -> Optional[T]

```

Returns the first item of the stack without removing it. Same as Stack.bottom.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#last)
last

```
@property
def last() -> Optional[T]

```

Returns the last item of the stack without removing it. Same as Stack.top.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#bottom)
bottom

```
@property
def bottom() -> Optional[T]

```

Returns the item on the bottom of the stack without removing it. Same as Stack.first.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#top)
top

```
@property
def top() -> Optional[T]

```

Returns the item on the top of the stack without removing it. Same as Stack.last.
### 
[​](https://guardrailsai.com/guardrails/docs/api_reference_markdown/generics_and_base_classes#length)
length

```
@property
def length() -> int

```

Returns the number of items in the Stack.
[ Formatters Previous ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/formatters)[ Guards Next ](https://guardrailsai.com/guardrails/docs/api_reference_markdown/guards)
Ctrl+I
[Powered byThis documentation is built and hosted on Mintlify, a developer documentation platform](https://www.mintlify.com?utm_campaign=poweredBy&utm_medium=referral&utm_source=snowglobe)
Assistant
Responses are generated using AI and may contain mistakes.
