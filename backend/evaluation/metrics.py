from dataclasses import dataclass
from typing import Any

import numpy as np


@dataclass
class BinaryMetrics:
    accuracy: float
    precision: float
    recall: float
    f1: float
    false_positive_rate: float
    false_negative_rate: float


def compute_binary_metrics(
    y_true: list[bool],
    y_pred: list[bool],
) -> BinaryMetrics:
    n = len(y_true)
    if n == 0:
        return BinaryMetrics(0.0, 0.0, 0.0, 0.0, 0.0, 0.0)
    tp = sum(1 for t, p in zip(y_true, y_pred) if t and p)
    tn = sum(1 for t, p in zip(y_true, y_pred) if not t and not p)
    fp = sum(1 for t, p in zip(y_true, y_pred) if not t and p)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t and not p)
    acc = (tp + tn) / n if n else 0.0
    prec = tp / (tp + fp) if (tp + fp) else 0.0
    rec = tp / (tp + fn) if (tp + fn) else 0.0
    f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) else 0.0
    fpr = fp / (fp + tn) if (fp + tn) else 0.0
    fnr = fn / (fn + tp) if (fn + tp) else 0.0
    return BinaryMetrics(acc, prec, rec, f1, fpr, fnr)


def latency_percentiles(latencies_ms: list[float]) -> dict[str, float]:
    if not latencies_ms:
        return {"p50": 0.0, "p90": 0.0, "p95": 0.0}
    a = np.asarray(latencies_ms, dtype=float)
    return {
        "p50": float(np.percentile(a, 50)),
        "p90": float(np.percentile(a, 90)),
        "p95": float(np.percentile(a, 95)),
    }


def confusion_matrix_counts(y_true: list[bool], y_pred: list[bool]) -> dict[str, Any]:
    tp = sum(1 for t, p in zip(y_true, y_pred) if t and p)
    tn = sum(1 for t, p in zip(y_true, y_pred) if not t and not p)
    fp = sum(1 for t, p in zip(y_true, y_pred) if not t and p)
    fn = sum(1 for t, p in zip(y_true, y_pred) if t and not p)
    return {"tp": tp, "tn": tn, "fp": fp, "fn": fn}


def sweep_thresholds(
    scores: list[float],
    y_true: list[bool],
    thresholds: list[float],
) -> list[dict[str, float]]:
    out: list[dict[str, float]] = []
    for th in thresholds:
        y_pred = [s >= th for s in scores]
        m = compute_binary_metrics(y_true, y_pred)
        out.append({"threshold": th, "f1": m.f1, "precision": m.precision, "recall": m.recall})
    return out
