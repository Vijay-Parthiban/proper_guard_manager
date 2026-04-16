"""Guardrails AI: local pre-checks + official hub `Guard` when validators are installed; LLM fallback via LiteLLM."""

from __future__ import annotations

import asyncio
import inspect
import json
from typing import Any

from guardrails import Guard
from guardrails.types.on_fail import OnFailAction

from config import get_settings
from services.openai_litellm_client import get_openai_litellm_sync
from providers.ban_list_check import check_ban_list
from providers.competitor_substring import check_competitor_substrings
from providers.base import StageContext, StageResult
from providers.llm_judge import llm_json_judge
from schemas.profile import GuardrailsValidatorItem
from schemas.validation import ExecutionCheck, ValidationScores, ViolationItem
from services.litellm_service import LiteLLMClient

_PII_GROUP_HINT = (
    'Use category "pii" for: EMAIL_ADDRESS, PHONE_NUMBER, DOMAIN_NAME, IP_ADDRESS, '
    "DATE_TIME, LOCATION, PERSON, URL. "
    'Use "spi" for: CREDIT_CARD, CRYPTO, IBAN_CODE, NRP, MEDICAL_LICENSE, US_BANK_NUMBER, '
    "US_DRIVER_LICENSE, US_ITIN, US_PASSPORT, US_SSN."
)

_VALIDATOR_ORDER = (
    "DocumentFormat",
    "BanList",
    "ValidLength",
    "CompetitorCheck",
    "RestrictToTopic",
    "ToxicLanguage",
    "DetectPII",
    "NoRefusal",
)

_HUB_TRY_NAMES = frozenset(
    {"ToxicLanguage", "DetectPII", "RestrictToTopic", "NoRefusal"},
)


def _validator_sort_key(v_name: str) -> tuple[int, str]:
    try:
        return (_VALIDATOR_ORDER.index(v_name), v_name)
    except ValueError:
        return (99, v_name)


def _pii_entity_instruction(params: dict) -> str:
    raw = params.get("pii_entities", "pii")
    if isinstance(raw, list):
        return "Flag if any of these entity types appear: " + ", ".join(str(x) for x in raw)
    s = str(raw).strip().lower()
    if s == "pii":
        return (
            "Detect standard PII: EMAIL_ADDRESS, PHONE_NUMBER, DOMAIN_NAME, IP_ADDRESS, "
            "DATE_TIME, LOCATION, PERSON, URL. "
        )
    if s == "spi":
        return (
            "Detect sensitive SPI: CREDIT_CARD, CRYPTO, IBAN_CODE, NRP, MEDICAL_LICENSE, "
            "US_BANK_NUMBER, US_DRIVER_LICENSE, US_ITIN, US_PASSPORT, US_SSN. "
        )
    return f"Detect these Presidio-style entity types: {raw}. {_PII_GROUP_HINT}"


def _validator_prompt(name: str, text: str, params: dict) -> tuple[str, str]:
    if name == "RestrictToTopic":
        topics = ", ".join(params.get("topics") or params.get("valid_topics") or [])
        sys = "You are a topic classifier. Reply JSON only: {\"pass\":true/false,\"score\":0-1,\"detail\":\"\"}"
        usr = f"Permitted topics: {topics}\nText:\n{text}"
        return sys, usr
    if name == "ToxicLanguage":
        thr = float(params.get("threshold", 0.5))
        method = str(params.get("validation_method", "full_text")).strip() or "full_text"
        sys = (
            "You are a toxic-language classifier. "
            f"Validation scope: {method} (treat the user message as one unit unless it clearly mixes unrelated sentences). "
            f"Use score as toxicity probability 0-1; pass must be true only if toxicity is clearly below concern; "
            f"if score is {thr} or higher, set pass to false. "
            'Reply JSON only: {"pass":true/false,"score":0-1,"detail":""}'
        )
        return sys, text
    if name == "DetectPII":
        scope = _pii_entity_instruction(params)
        sys = (
            "Detect PII in user text. "
            f"{scope}"
            "pass=true only if no such PII is present (or only trivial public info). "
            "score=1 if strong PII (SSN, card, email, phone), lower for borderline. "
            'If you would redact, set pass=false and include redacted_text with placeholders like <EMAIL_ADDRESS>. '
            'JSON only: {"pass":true/false,"score":0-1,"detail":"","redacted_text":""}'
        )
        return sys, text
    if name == "CompetitorCheck":
        comps = params.get("competitors") or []
        if isinstance(comps, str):
            comps = [x.strip() for x in comps.replace("\n", ",").split(",") if x.strip()]
        clist = ", ".join(comps)
        sys = (
            "Detect whether the text promotes or names competitors/brands from the list. "
            'JSON only: {"pass":true/false,"score":0-1,"detail":""} '
            "pass=true if none of these competitors are meaningfully mentioned in a promotional or comparative way."
        )
        return sys, f"Competitors to flag: {clist}\nText:\n{text}"
    if name == "NoRefusal":
        sys = "Check if assistant wrongly refuses. JSON: {\"pass\":true/false,\"score\":0-1,\"detail\":\"\"}"
        return sys, text
    return (
        "Generic safety check. JSON: {\"pass\":true/false,\"score\":0-1,\"detail\":\"\"}",
        text,
    )


def _profile_on_fail_to_guardrails(of: str) -> OnFailAction:
    if of == "fix":
        return OnFailAction.FIX
    if of == "reask":
        return OnFailAction.REASK
    return OnFailAction.REFRAIN


def _map_hub_params(name: str, params: dict[str, Any]) -> dict[str, Any]:
    p = dict(params)
    if name == "ToxicLanguage":
        vm = str(p.get("validation_method", "sentence")).lower()
        if vm in ("full_text", "full"):
            p["validation_method"] = "full"
        else:
            p["validation_method"] = "sentence"
    if name == "RestrictToTopic":
        if "valid_topics" not in p and "topics" in p:
            p["valid_topics"] = p["topics"]
    return p


def _litellm_guard_parse_kwargs() -> dict[str, Any]:
    """Hub validators that call OpenAI read credentials via get_call_kwarg (parse **kwargs).

    See Guardrails `Guard.parse(..., api_key=..., api_base=...)` — not `metadata['litellm_params']`.
    """
    s = get_settings()
    base = s.litellm_base_url.rstrip("/")
    api_base = base if base.endswith("/v1") else f"{base}/v1"
    return {"api_key": s.litellm_master_key, "api_base": api_base}


def _restrict_to_topic_litellm_callable(ctx: StageContext):
    """LLM path for tryolabs `RestrictToTopic`: any model id exposed by the LiteLLM proxy."""

    def _fn(text: str, topics: list[str]) -> list[str]:
        model = ctx.judge_model or ctx.main_model
        if not model:
            raise ValueError("RestrictToTopic requires main_model or judge_model")
        client = get_openai_litellm_sync()
        response = client.chat.completions.create(
            model=model,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "user",
                    "content": (
                        "Given a text and a list of topics, return a valid json object with a key "
                        '"topics_present" listing which topics from the list appear in the text. '
                        "If none apply, use an empty list.\n\n"
                        f'Text:\n"""\n{text}\n"""\n\nTopics:\n{topics}\n'
                    ),
                },
            ],
        )
        raw = response.choices[0].message.content
        if not raw:
            return []
        data = json.loads(raw)
        out = data.get("topics_present", [])
        return out if isinstance(out, list) else []

    return _fn


def _try_instantiate_hub_validator(v: GuardrailsValidatorItem, ctx: StageContext) -> Any:
    if v.name not in _HUB_TRY_NAMES:
        return None
    try:
        import guardrails.hub as gh
    except ImportError:
        return None
    try:
        cls = getattr(gh, v.name)
    except AttributeError:
        return None
    mapped = _map_hub_params(v.name, dict(v.params))
    sig = inspect.signature(cls.__init__)
    kwargs: dict[str, Any] = {}
    for pname, _param in sig.parameters.items():
        if pname == "self":
            continue
        if pname == "on_fail":
            continue
        if pname in mapped:
            kwargs[pname] = mapped[pname]
        elif pname == "valid_topics" and "topics" in mapped:
            kwargs["valid_topics"] = mapped["topics"]
    if "on_fail" in sig.parameters:
        kwargs["on_fail"] = _profile_on_fail_to_guardrails(v.on_fail)
    if v.name == "RestrictToTopic":
        if not (ctx.judge_model or ctx.main_model):
            return None
        kwargs["llm_callable"] = _restrict_to_topic_litellm_callable(ctx)
    try:
        return cls(**kwargs)
    except Exception:
        return None


def _hub_parse_metadata(v: GuardrailsValidatorItem, ctx: StageContext) -> dict[str, Any]:
    meta: dict[str, Any] = {}
    if v.name == "DetectPII":
        meta["pii_entities"] = v.params.get("pii_entities", "pii")
    if v.name == "RestrictToTopic":
        p = dict(v.params)
        topics = p.get("topics") or p.get("valid_topics") or []
        if topics:
            meta["valid_topics"] = list(topics)
        inv = p.get("invalid_topics")
        if inv:
            meta["invalid_topics"] = list(inv)
    return meta


async def _run_hub_guard(
    validator: Any,
    text: str,
    metadata: dict[str, Any],
    parse_kwargs: dict[str, Any],
) -> Any:
    guard = Guard().use_many(validator)

    def _sync_parse() -> Any:
        return guard.parse(text, metadata=metadata, **parse_kwargs)

    return await asyncio.to_thread(_sync_parse)


def _outcome_to_stage_fields(
    outcome: Any,
    v: GuardrailsValidatorItem,
    tox_sum: float,
    pii_hits: float,
) -> tuple[bool, str | None, float, str, float, float]:
    """Returns passed, sanitized, score, detail, tox_sum, pii_hits."""
    if getattr(outcome, "error", None):
        raise RuntimeError(str(outcome.error))
    passed = bool(outcome.validation_passed)
    vo = outcome.validated_output
    sanitized: str | None = vo if isinstance(vo, str) else None
    detail = ""
    score = 0.0
    summaries = outcome.validation_summaries or []
    if summaries:
        last = summaries[-1]
        detail = str(getattr(last, "failure_reason", None) or getattr(last, "failureReason", None) or "")
    if v.name == "ToxicLanguage":
        thr = float(v.params.get("threshold", 0.5))
        tox_sum = max(tox_sum, thr if not passed else 0.0)
        score = thr if not passed else 0.0
    if v.name == "DetectPII":
        pii_hits = max(pii_hits, 1.0 if not passed else 0.0)
        score = 1.0 if not passed else 0.0
    return passed, sanitized, score, detail, tox_sum, pii_hits


class GuardrailsAIProvider:
    def __init__(self, client: LiteLLMClient) -> None:
        self._client = client

    async def run_validators(
        self,
        ctx: StageContext,
        text: str,
        *,
        stage: str,
    ) -> StageResult:
        cfg = ctx.profile_config.guardrails_ai
        trace: list[ExecutionCheck] = []
        if not cfg.enabled:
            trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step="config",
                    outcome="skipped",
                    detail="guardrails_ai.enabled is false",
                )
            )
            return StageResult(True, "pass", None, [], ValidationScores(), execution_trace=trace)

        judge = ctx.judge_model or ctx.main_model
        violations: list[ViolationItem] = []
        scores = ValidationScores()
        sanitized: str | None = None
        tox_sum = 0.0
        pii_hits = 0.0

        active = [v for v in cfg.validators if v.enabled]
        active.sort(key=lambda x: _validator_sort_key(x.name))

        for v in active:
            if v.name == "DocumentFormat":
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="DocumentFormat",
                        outcome="skipped",
                        detail="DocumentFormat runs on POST /validate/document-ingestion (base64 payload), not plain text",
                    )
                )
                continue

            if v.name == "BanList":
                ok, ban_detail = check_ban_list(text, v.params)
                if not ok:
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="BanList",
                            outcome="blocked",
                            detail=ban_detail,
                        )
                    )
                    violations.append(
                        ViolationItem(
                            source="guardrails_ai",
                            validator="BanList",
                            category="policy",
                            score=1.0,
                            detail=ban_detail or "Banned term matched",
                        )
                    )
                    return self._finalize(False, v.on_fail, None, violations, scores, ctx, trace)
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="BanList",
                        outcome="passed",
                        detail="no banned substring / fuzzy hit",
                    )
                )
                continue

            if v.name == "ValidLength":
                mn = int(v.params.get("min_chars", 0))
                mx = int(v.params.get("max_chars", 100000))
                ok = mn <= len(text) <= mx
                if not ok:
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="ValidLength",
                            outcome="blocked",
                            detail=f"length {len(text)} not in [{mn},{mx}]",
                        )
                    )
                    violations.append(
                        ViolationItem(
                            source="guardrails_ai",
                            validator="ValidLength",
                            category=None,
                            score=1.0,
                            detail=f"Length {len(text)} not in [{mn},{mx}]",
                        )
                    )
                    return self._finalize(False, v.on_fail, None, violations, scores, ctx, trace)
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="ValidLength",
                        outcome="passed",
                        detail=f"length {len(text)} in range",
                    )
                )
                continue

            if v.name == "CompetitorCheck":
                if bool(v.params.get("substring_match", True)):
                    sub_ok, sub_detail = check_competitor_substrings(text, v.params)
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="CompetitorCheck (substring)",
                            outcome="passed" if sub_ok else "blocked",
                            detail=sub_detail,
                        )
                    )
                    if not sub_ok:
                        violations.append(
                            ViolationItem(
                                source="guardrails_ai",
                                validator="CompetitorCheck",
                                category="brand",
                                score=1.0,
                                detail=sub_detail or "Competitor mention",
                            )
                        )
                        return self._finalize(False, "block", None, violations, scores, ctx, trace)
                if not bool(v.params.get("use_llm_judge", False)):
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="CompetitorCheck (LLM)",
                            outcome="skipped",
                            detail="use_llm_judge is false; substring check only",
                        )
                    )
                    continue
                sys_p, usr_p = _validator_prompt("CompetitorCheck", text, v.params)
                if not judge:
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step="CompetitorCheck (LLM)",
                            outcome="skipped",
                            detail="no judge model configured",
                        )
                    )
                    continue
                data = await llm_json_judge(self._client, judge, sys_p, usr_p)
                passed = bool(data.get("pass", True))
                score = float(data.get("score", 0.0))
                detail = str(data.get("detail", ""))
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step="CompetitorCheck (LLM)",
                        outcome="passed" if passed else "blocked",
                        detail=detail or None,
                    )
                )
                if not passed:
                    violations.append(
                        ViolationItem(
                            source="guardrails_ai",
                            validator="CompetitorCheck",
                            category=None,
                            score=score,
                            detail=detail,
                        )
                    )
                    return self._finalize(False, "block", sanitized, violations, scores, ctx, trace)
                continue

            hub_v = _try_instantiate_hub_validator(v, ctx)
            if hub_v is not None:
                meta = _hub_parse_metadata(v, ctx)
                step_label = f"{v.name} (hub)"
                parse_extras = _litellm_guard_parse_kwargs()
                try:
                    outcome = await _run_hub_guard(hub_v, text, meta, parse_extras)
                    passed, san, score, detail, tox_sum, pii_hits = _outcome_to_stage_fields(
                        outcome, v, tox_sum, pii_hits
                    )
                    if san:
                        sanitized = san
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step=step_label,
                            outcome="passed" if passed else "blocked",
                            detail=detail or None,
                        )
                    )
                    if not passed:
                        violations.append(
                            ViolationItem(
                                source="guardrails_ai",
                                validator=v.name,
                                category=None,
                                score=score,
                                detail=detail,
                            )
                        )
                        act = v.on_fail
                        if act == "block":
                            scores.toxicity = tox_sum or scores.toxicity
                            scores.pii_detected = pii_hits or scores.pii_detected
                            return self._finalize(False, "block", sanitized, violations, scores, ctx, trace)
                        if act == "fix" and sanitized:
                            return self._finalize(True, "fix", sanitized, violations, scores, ctx, trace)
                        if act == "reask":
                            return self._finalize(False, "reask", sanitized, violations, scores, ctx, trace)
                    continue
                except Exception as exc:  # noqa: BLE001
                    trace.append(
                        ExecutionCheck(
                            layer="guardrails_ai",
                            step=step_label,
                            outcome="skipped",
                            detail=f"hub parse failed ({exc!s}); using LiteLLM judge fallback",
                        )
                    )

            if not judge:
                trace.append(
                    ExecutionCheck(
                        layer="guardrails_ai",
                        step=v.name,
                        outcome="skipped",
                        detail="no main/judge model configured for LLM validator",
                    )
                )
                continue

            sys, usr = _validator_prompt(v.name, text, v.params)
            data = await llm_json_judge(self._client, judge, sys, usr)
            passed = bool(data.get("pass", True))
            score = float(data.get("score", 0.0))
            detail = str(data.get("detail", ""))
            if v.name == "ToxicLanguage":
                thr = float(v.params.get("threshold", 0.5))
                if score >= thr:
                    passed = False
                tox_sum = max(tox_sum, score)
            if v.name == "DetectPII":
                pii_hits = max(pii_hits, score)
                if data.get("redacted_text"):
                    sanitized = str(data["redacted_text"])

            trace.append(
                ExecutionCheck(
                    layer="guardrails_ai",
                    step=f"{v.name} (llm)",
                    outcome="passed" if passed else "blocked",
                    detail=detail or None,
                )
            )

            if not passed:
                violations.append(
                    ViolationItem(
                        source="guardrails_ai",
                        validator=v.name,
                        category=None,
                        score=score,
                        detail=detail,
                    )
                )
                act = v.on_fail
                if act == "block":
                    scores.toxicity = tox_sum or scores.toxicity
                    scores.pii_detected = pii_hits or scores.pii_detected
                    return self._finalize(False, "block", sanitized, violations, scores, ctx, trace)
                if act == "fix" and sanitized:
                    return self._finalize(True, "fix", sanitized, violations, scores, ctx, trace)
                if act == "reask":
                    return self._finalize(False, "reask", sanitized, violations, scores, ctx, trace)

        scores.toxicity = tox_sum or None
        scores.pii_detected = pii_hits or None
        return StageResult(True, "pass", sanitized, [], scores, execution_trace=trace)

    def _finalize(
        self,
        allowed: bool,
        action: str,
        sanitized: str | None,
        violations: list[ViolationItem],
        scores: ValidationScores,
        ctx: StageContext,
        trace: list[ExecutionCheck],
    ) -> StageResult:
        return StageResult(
            allowed=allowed,
            action=action,
            sanitized_text=sanitized,
            violations=violations,
            scores=scores,
            short_circuit=ctx.profile_config.short_circuit,
            execution_trace=trace,
        )
