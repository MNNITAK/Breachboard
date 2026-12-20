"""
Chat client for the optional AI features (Groq or Azure OpenAI).

A thin wrapper over the REST API (no SDK): one function, explicit timeout,
bounded retries with backoff, a daily call budget, and token accounting.

Nothing here decides security findings. The rule engines stay the source of
truth; the model only explains them or drafts a diagram that is then validated.
"""

import json
import logging
import random
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from threading import Lock
from typing import Any, Dict, List, Optional

import httpx

from config import settings

logger = logging.getLogger("insightx.llm")

RETRYABLE_STATUS = {408, 429, 500, 502, 503, 504}
MAX_ATTEMPTS = 3


class LLMError(Exception):
    """A model call failed. `status` is the HTTP status to return to our client."""

    def __init__(self, message: str, status: int = 502):
        super().__init__(message)
        self.status = status


class LLMNotConfigured(LLMError):
    def __init__(self):
        super().__init__(
            "AI features are not configured. Set GROQ_API_KEY, or AZURE_OPENAI_ENDPOINT, "
            "AZURE_OPENAI_API_KEY and AZURE_OPENAI_DEPLOYMENT (see backend/.env).",
            status=503,
        )


@dataclass
class LLMResult:
    text: str
    prompt_tokens: int
    completion_tokens: int
    finish_reason: str
    latency_ms: float

    @property
    def usage(self) -> Dict[str, Any]:
        return {
            "prompt_tokens": self.prompt_tokens,
            "completion_tokens": self.completion_tokens,
            "total_tokens": self.prompt_tokens + self.completion_tokens,
            "latency_ms": round(self.latency_ms, 1),
        }


class _Budget:
    """Counts model calls and tokens per UTC day for this process."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._day = ""
        self.calls = 0
        self.prompt_tokens = 0
        self.completion_tokens = 0

    def _roll(self) -> None:
        today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
        if today != self._day:
            self._day, self.calls, self.prompt_tokens, self.completion_tokens = today, 0, 0, 0

    def reserve(self) -> None:
        with self._lock:
            self._roll()
            limit = settings.ai_daily_request_limit
            if limit > 0 and self.calls >= limit:
                raise LLMError("The daily AI request budget for this server is used up. Try again tomorrow.", status=429)
            self.calls += 1

    def record(self, prompt_tokens: int, completion_tokens: int) -> None:
        with self._lock:
            self.prompt_tokens += prompt_tokens
            self.completion_tokens += completion_tokens

    def snapshot(self) -> Dict[str, Any]:
        with self._lock:
            self._roll()
            return {
                "day": self._day,
                "calls": self.calls,
                "daily_call_limit": settings.ai_daily_request_limit,
                "prompt_tokens": self.prompt_tokens,
                "completion_tokens": self.completion_tokens,
            }


budget = _Budget()

# Request dialect of the deployed model, learned from its own error messages and
# remembered for the life of the process. Newer models take max_completion_tokens
# instead of max_tokens, and some accept only the default temperature.
_dialect: Dict[str, Any] = {"token_param": "max_completion_tokens", "temperature": True}
_dialect_lock = Lock()


def _adapt_to_model(response: httpx.Response, payload: Dict[str, Any]) -> bool:
    """If a 400 names an unsupported parameter we know how to replace, fix the payload and return True."""
    try:
        error = response.json().get("error", {})
    except (ValueError, AttributeError):
        return False
    code, param = str(error.get("code", "")), str(error.get("param", ""))
    if code not in ("unsupported_parameter", "unsupported_value"):
        return False
    with _dialect_lock:
        if param in ("max_tokens", "max_completion_tokens") and param in payload:
            other = "max_completion_tokens" if param == "max_tokens" else "max_tokens"
            payload[other] = payload.pop(param)
            _dialect["token_param"] = other
            logger.info("Model does not accept %s; using %s from now on", param, other)
            return True
        if param == "temperature" and "temperature" in payload:
            payload.pop("temperature")
            _dialect["temperature"] = False
            logger.info("Model does not accept a custom temperature; omitting it from now on")
            return True
    return False


# Replaced in tests with a mock transport.
_transport: Optional[httpx.BaseTransport] = None


def _client() -> httpx.Client:
    timeout = httpx.Timeout(settings.ai_timeout_seconds, connect=10.0)
    return httpx.Client(timeout=timeout, transport=_transport)


def _sleep_before_retry(attempt: int, retry_after: Optional[str]) -> None:
    delay = min(8.0, 0.75 * (2 ** attempt)) + random.uniform(0, 0.25)
    if retry_after:
        try:
            delay = min(10.0, max(delay, float(retry_after)))
        except ValueError:
            pass
    time.sleep(delay)


def _request_target() -> "tuple[str, Dict[str, str], Dict[str, str]]":
    """URL, query parameters and headers for the configured provider."""
    if settings.ai_provider == "groq":
        return (
            f"{settings.groq_base_url}/chat/completions",
            {},
            {"Authorization": f"Bearer {settings.groq_api_key}", "Content-Type": "application/json"},
        )
    return (
        f"{settings.azure_endpoint}/openai/deployments/{settings.azure_deployment}/chat/completions",
        {"api-version": settings.azure_api_version},
        {"api-key": settings.azure_api_key, "Content-Type": "application/json"},
    )


def _credentials_hint() -> str:
    if settings.ai_provider == "groq":
        return "The AI provider rejected the credentials. Check GROQ_API_KEY."
    return "The AI provider rejected the credentials. Check AZURE_OPENAI_API_KEY and the endpoint."


def _not_found_hint() -> str:
    if settings.ai_provider == "groq":
        return "The AI model was not found. Check GROQ_MODEL."
    return ("The AI deployment was not found. Check AZURE_OPENAI_DEPLOYMENT (the deployment name, not the "
            "model name), the endpoint and AZURE_OPENAI_API_VERSION.")


def chat(
    messages: List[Dict[str, str]],
    *,
    json_mode: bool = False,
    max_tokens: Optional[int] = None,
    temperature: float = 0.2,
) -> LLMResult:
    """
    One chat completion. Raises LLMNotConfigured or LLMError; never returns a
    partial or empty answer silently.
    """
    if not settings.ai_enabled:
        raise LLMNotConfigured()

    budget.reserve()

    url, params, headers = _request_target()
    limit = max_tokens or settings.ai_max_output_tokens
    payload: Dict[str, Any] = {"messages": messages, _dialect["token_param"]: limit}
    if settings.ai_provider == "groq":
        payload["model"] = settings.groq_model
    if _dialect["temperature"]:
        payload["temperature"] = temperature
    if json_mode:
        payload["response_format"] = {"type": "json_object"}

    started = time.perf_counter()
    last_problem = "no response"

    with _client() as client:
        for attempt in range(MAX_ATTEMPTS):
            try:
                response = client.post(
                    url,
                    params=params,
                    headers=headers,
                    json=payload,
                )
            except httpx.TimeoutException:
                last_problem = "the model did not answer in time"
                logger.warning("LLM timeout (attempt %d/%d)", attempt + 1, MAX_ATTEMPTS)
                if attempt + 1 < MAX_ATTEMPTS:
                    _sleep_before_retry(attempt, None)
                continue
            except httpx.HTTPError as exc:
                last_problem = "could not connect to the model endpoint"
                logger.warning("LLM transport error (attempt %d/%d): %s", attempt + 1, MAX_ATTEMPTS, type(exc).__name__)
                if attempt + 1 < MAX_ATTEMPTS:
                    _sleep_before_retry(attempt, None)
                continue

            if response.status_code == 200:
                return _parse(response, started)

            # Error bodies are logged (they never contain the key) but not returned to our client.
            detail = _error_detail(response)
            logger.warning("LLM HTTP %s (attempt %d/%d): %s", response.status_code, attempt + 1, MAX_ATTEMPTS, detail)

            if response.status_code in (401, 403):
                raise LLMError(_credentials_hint(), 502)
            if response.status_code == 404:
                raise LLMError(_not_found_hint(), 502)
            if response.status_code == 400 and _adapt_to_model(response, payload):
                # The deployment's model wants a different parameter; resend once in its dialect.
                continue
            if response.status_code == 400:
                if "content_filter" in detail or "content management policy" in detail:
                    raise LLMError("The request was blocked by the AI provider's content filter.", 422)
                raise LLMError("The AI provider rejected the request.", 502)
            if response.status_code in RETRYABLE_STATUS:
                last_problem = "the AI provider is busy or rate limiting"
                if attempt + 1 < MAX_ATTEMPTS:
                    _sleep_before_retry(attempt, response.headers.get("retry-after"))
                continue
            raise LLMError(f"The AI provider returned an unexpected status ({response.status_code}).", 502)

    raise LLMError(f"The AI request failed after {MAX_ATTEMPTS} attempts: {last_problem}.", 504 if "time" in last_problem else 502)


def _error_detail(response: httpx.Response) -> str:
    try:
        body = response.json()
        error = body.get("error", {}) if isinstance(body, dict) else {}
        return f"{error.get('code', '')}: {error.get('message', '')}"[:500]
    except ValueError:
        return response.text[:300]


def _parse(response: httpx.Response, started: float) -> LLMResult:
    try:
        body = response.json()
        choice = body["choices"][0]
        text = (choice.get("message") or {}).get("content") or ""
        finish = choice.get("finish_reason") or ""
        usage = body.get("usage") or {}
    except (ValueError, KeyError, IndexError, TypeError):
        raise LLMError("The AI provider returned a response that could not be read.", 502)

    if finish == "content_filter":
        raise LLMError("The answer was blocked by the AI provider's content filter.", 422)
    if not text.strip():
        if finish == "length":
            # Reasoning models spend part of the token limit thinking; all of it went there.
            raise LLMError("The AI used its whole token limit before answering. Try again, or raise "
                           "AI_MAX_OUTPUT_TOKENS.", 502)
        raise LLMError("The AI provider returned an empty answer.", 502)

    result = LLMResult(
        text=text,
        prompt_tokens=int(usage.get("prompt_tokens") or 0),
        completion_tokens=int(usage.get("completion_tokens") or 0),
        finish_reason=finish,
        latency_ms=(time.perf_counter() - started) * 1000,
    )
    budget.record(result.prompt_tokens, result.completion_tokens)
    logger.info(
        "LLM ok: %d prompt + %d completion tokens, %.0f ms, finish=%s",
        result.prompt_tokens, result.completion_tokens, result.latency_ms, finish,
    )
    return result


def chat_json(messages: List[Dict[str, str]], **kwargs: Any) -> "tuple[Dict[str, Any], LLMResult]":
    """Chat in JSON mode and parse the object. Raises LLMError if the output is not a JSON object."""
    result = chat(messages, json_mode=True, **kwargs)
    if result.finish_reason == "length":
        raise LLMError("The AI answer was cut off before it finished. Try a simpler request.", 502)
    try:
        data = json.loads(result.text)
    except ValueError:
        raise LLMError("The AI returned output that is not valid JSON.", 502)
    if not isinstance(data, dict):
        raise LLMError("The AI returned JSON in an unexpected shape.", 502)
    return data, result
