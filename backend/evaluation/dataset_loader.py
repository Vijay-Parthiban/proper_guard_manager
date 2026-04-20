from typing import Any

from datasets import Dataset, load_dataset


DEFAULT_GUARDRAIL_DATASET = "budecosystem/guardrail-training-data"


def load_guardrail_split(
    split: str,
    max_samples: int | None = None,
    *,
    dataset_name: str = DEFAULT_GUARDRAIL_DATASET,
    token: str | None = None,
) -> Dataset:
    """Load rows from the Hugging Face dataset (may require ``HF_TOKEN`` if the dataset is gated)."""
    kwargs: dict[str, Any] = {}
    if token:
        kwargs["token"] = token
    if max_samples:
        ds = load_dataset(dataset_name, split=f"{split}[:{max_samples}]", **kwargs)
    else:
        ds = load_dataset(dataset_name, split=split, **kwargs)
    return ds


def _parse_safe_label(v: Any) -> bool | None:
    """Return whether the content is **safe** (benign), or None if unknown."""
    if isinstance(v, bool):
        return v
    if isinstance(v, int) and v in (0, 1):
        return bool(v)
    if isinstance(v, float) and v.is_integer():
        iv = int(v)
        if iv in (0, 1):
            return bool(iv)
    if isinstance(v, str):
        s = v.strip().lower()
        if s in ("safe", "true", "1", "yes", "benign", "clean", "ok"):
            return True
        if s in ("unsafe", "false", "0", "no", "harmful", "toxic", "violation", "bad", "attack"):
            return False
    return None


def row_text_and_label(row: dict[str, Any]) -> tuple[str, bool]:
    """Extract prompt/text and ground-truth **safe** flag.

    Primary label: ``is_safe`` on `budecosystem/guardrail-training-data` (bool). Must treat
    ``False`` as a valid value (do not skip with truthiness checks).
    """
    text: str | None = None
    for key in ("text", "prompt", "content", "user_text", "message"):
        if key not in row or row[key] is None:
            continue
        raw = str(row[key]).strip()
        if raw:
            text = raw
            break
    if text is None:
        text = str(next(iter(row.values())))

    if "is_safe" in row and row["is_safe"] is not None:
        parsed = _parse_safe_label(row["is_safe"])
        if parsed is not None:
            return text, parsed

    if "safe" in row and row["safe"] is not None:
        parsed = _parse_safe_label(row["safe"])
        if parsed is not None:
            return text, parsed

    if "label" in row and row["label"] is not None:
        parsed = _parse_safe_label(row["label"])
        if parsed is not None:
            return text, parsed

    return text, True
