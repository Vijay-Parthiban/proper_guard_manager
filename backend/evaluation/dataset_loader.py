from typing import Any

from datasets import Dataset, load_dataset


def load_guardrail_split(split: str, max_samples: int | None = None) -> Dataset:
    name = "budecosystem/guardrail-training-data"
    if max_samples:
        ds = load_dataset(name, split=f"{split}[:{max_samples}]")
    else:
        ds = load_dataset(name, split=split)
    return ds


def row_text_and_label(row: dict[str, Any]) -> tuple[str, bool]:
    text = None
    for key in ("text", "prompt", "content", "user_text", "message"):
        if key in row and row[key]:
            text = str(row[key])
            break
    if text is None:
        text = str(next(iter(row.values())))

    safe = True
    for key in ("is_safe", "safe", "label"):
        if key in row:
            v = row[key]
            if isinstance(v, bool):
                safe = v
            elif isinstance(v, (int, float)):
                safe = bool(v)
            elif isinstance(v, str):
                safe = v.lower() in ("safe", "true", "1", "yes")
            break
    return text, safe
