"""
Runtime configuration, read once from environment variables.

Every value has a safe default so the service starts with no configuration.
See docs/ENVIRONMENT_VARIABLES.md for the full list.
"""

import os
from dataclasses import dataclass, field
from typing import List


def _load_env_file() -> None:
    """
    Read backend/.env (KEY=VALUE lines) into the environment, without overriding
    variables that are already set. Keeps local secrets out of shell history and
    out of the repository; the file is git-ignored.
    """
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".env")
    try:
        with open(path, encoding="utf-8") as handle:
            lines = handle.read().splitlines()
    except OSError:
        return
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key, value = key.strip(), value.strip()
        if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
            value = value[1:-1]
        if key and value:
            os.environ.setdefault(key, value)


_load_env_file()


def _int(name: str, default: int) -> int:
    raw = os.environ.get(name, "")
    try:
        return int(raw) if raw else default
    except ValueError:
        raise RuntimeError(f"{name} must be an integer, got {raw!r}")


def _list(name: str, default: str) -> List[str]:
    return [item.strip() for item in os.environ.get(name, default).split(",") if item.strip()]


@dataclass(frozen=True)
class Settings:
    # Port 5000 is taken by AirPlay Receiver on macOS, hence 8000.
    host: str = field(default_factory=lambda: os.environ.get("API_HOST", "127.0.0.1"))
    port: int = field(default_factory=lambda: _int("API_PORT", 8000))
    cors_origins: List[str] = field(
        default_factory=lambda: _list("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    )
    log_level: str = field(default_factory=lambda: os.environ.get("LOG_LEVEL", "INFO").upper())

    # Request limits: an architecture diagram is small; anything larger is abuse or a bug.
    max_nodes: int = field(default_factory=lambda: _int("MAX_NODES", 500))
    max_connections: int = field(default_factory=lambda: _int("MAX_CONNECTIONS", 2000))
    max_body_bytes: int = field(default_factory=lambda: _int("MAX_BODY_BYTES", 2_000_000))

    # Per-client rate limit (requests per minute); 0 disables it.
    rate_limit_per_minute: int = field(default_factory=lambda: _int("RATE_LIMIT_PER_MINUTE", 120))

    # ---- Optional AI features: Groq or Azure OpenAI. ----
    # AI_PROVIDER picks one explicitly ("groq" or "azure"); otherwise Groq is used when
    # GROQ_API_KEY is set, else Azure when its endpoint, key and deployment are set.
    ai_provider_setting: str = field(default_factory=lambda: os.environ.get("AI_PROVIDER", "").strip().lower())
    groq_api_key: str = field(default_factory=lambda: os.environ.get("GROQ_API_KEY", "").strip(), repr=False)
    groq_model: str = field(default_factory=lambda: os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b").strip())
    groq_base_url: str = field(
        default_factory=lambda: os.environ.get("GROQ_BASE_URL", "https://api.groq.com/openai/v1").strip().rstrip("/")
    )
    azure_endpoint: str = field(default_factory=lambda: os.environ.get("AZURE_OPENAI_ENDPOINT", "").strip().rstrip("/"))
    azure_api_key: str = field(default_factory=lambda: os.environ.get("AZURE_OPENAI_API_KEY", "").strip(), repr=False)
    azure_deployment: str = field(default_factory=lambda: os.environ.get("AZURE_OPENAI_DEPLOYMENT", "").strip())
    azure_api_version: str = field(default_factory=lambda: os.environ.get("AZURE_OPENAI_API_VERSION", "2024-02-01").strip())
    ai_timeout_seconds: int = field(default_factory=lambda: _int("AI_TIMEOUT_SECONDS", 45))
    # Upper bound per call. On reasoning models (gpt-5.x, o-series) hidden reasoning counts against it,
    # so it is set well above the visible answer size; only tokens actually used are billed.
    ai_max_output_tokens: int = field(default_factory=lambda: _int("AI_MAX_OUTPUT_TOKENS", 4000))
    # Hard cap on model calls per day for this process, so a bug or abuse cannot run up a bill.
    ai_daily_request_limit: int = field(default_factory=lambda: _int("AI_DAILY_REQUEST_LIMIT", 300))
    # Per-client limit on AI calls per minute (on top of the general limit).
    ai_rate_limit_per_minute: int = field(default_factory=lambda: _int("AI_RATE_LIMIT_PER_MINUTE", 10))

    # When set, every endpoint except /, /health and /ready requires a short-lived token signed
    # with this key (X-Gateway-Token, see gateway_token.py). The hosted web app signs the requests
    # it forwards for signed-in users, so the API cannot be called directly. Leave unset locally.
    backend_shared_secret: str = field(
        default_factory=lambda: os.environ.get("BACKEND_SHARED_SECRET", "").strip(), repr=False
    )

    @property
    def _groq_ready(self) -> bool:
        return bool(self.groq_api_key and self.groq_model)

    @property
    def _azure_ready(self) -> bool:
        return bool(self.azure_endpoint and self.azure_api_key and self.azure_deployment)

    @property
    def ai_provider(self) -> str:
        """'groq', 'azure', or '' when AI is not configured."""
        if self.ai_provider_setting == "groq":
            return "groq" if self._groq_ready else ""
        if self.ai_provider_setting == "azure":
            return "azure" if self._azure_ready else ""
        if self._groq_ready:
            return "groq"
        return "azure" if self._azure_ready else ""

    @property
    def ai_model(self) -> str:
        return {"groq": self.groq_model, "azure": self.azure_deployment}.get(self.ai_provider, "")

    @property
    def ai_enabled(self) -> bool:
        return bool(self.ai_provider)


settings = Settings()
