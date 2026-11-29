"""
Application configuration loaded from environment variables (or backend/.env).
Uses Pydantic Settings for validation and type safety.
"""

from functools import lru_cache

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",  # ignore unknown variables instead of crashing
    )

    # ── Database ──────────────────────────────────────────────────────────────
    database_url: str

    # ── Redis ─────────────────────────────────────────────────────────────────
    redis_url: str = "redis://localhost:6379/0"

    # ── GitHub OAuth ──────────────────────────────────────────────────────────
    github_client_id: str
    github_client_secret: str
    github_webhook_secret: str

    # ── JWT ───────────────────────────────────────────────────────────────────
    jwt_secret_key: str
    jwt_algorithm: str = "HS256"
    jwt_access_token_expire_minutes: int = 60
    jwt_refresh_token_expire_days: int = 7

    # ── AI ────────────────────────────────────────────────────────────────────
    gemini_api_key: str = ""
    # Model names change over time. If Google retires this one, set GEMINI_MODEL
    # in backend/.env to a current model from https://ai.google.dev/gemini-api/docs/models
    gemini_model: str = "gemini-3.8-flash"

    # ── Encryption (for GitHub token storage) ────────────────────────────────
    encryption_key: str = ""

    # ── App ───────────────────────────────────────────────────────────────────
    app_env: str = "development"
    app_url: str = "http://localhost:8000"
    frontend_url: str = "http://localhost:3000"
    sql_echo: bool = False  # print every SQL query (very noisy; only for debugging)

    # ── How analyses run ──────────────────────────────────────────────────────
    # "celery": separate worker + Redis (default).  "inline": inside the web server (no Redis/worker).
    analysis_mode: str = "celery"

    # ── Celery ────────────────────────────────────────────────────────────────
    celery_broker_url: str = "redis://localhost:6379/0"
    celery_result_backend: str = "redis://localhost:6379/1"

    @field_validator("database_url")
    @classmethod
    def _normalize_database_url(cls, url: str) -> str:
        """Accept the URL exactly as Neon/Railway/Render/Supabase print it.

        Providers give `postgresql://…?sslmode=require&channel_binding=require`, but this app uses the
        asyncpg driver, which needs `postgresql+asyncpg://` and spells the option `ssl=require`.
        """
        from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

        url = url.strip()
        for prefix in ("postgres://", "postgresql://"):
            if url.startswith(prefix):
                url = "postgresql+asyncpg://" + url[len(prefix):]
        parts = urlsplit(url)
        query = []
        for key, value in parse_qsl(parts.query, keep_blank_values=True):
            if key == "sslmode":
                key = "ssl"
            if key in ("channel_binding", "options"):  # not understood by asyncpg
                continue
            query.append((key, value))
        return urlunsplit(parts._replace(query=urlencode(query)))

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def cors_origins(self) -> list[str]:
        return [self.frontend_url]


@lru_cache
def get_settings() -> Settings:
    """Cached settings instance — call this everywhere instead of Settings()."""
    return Settings()
