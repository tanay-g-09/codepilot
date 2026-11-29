from app.config import Settings

BASE = dict(github_client_id="x", github_client_secret="x", github_webhook_secret="x", jwt_secret_key="x")


def url(raw: str) -> str:
    return Settings(database_url=raw, _env_file=None, **BASE).database_url


def test_neon_style_url_is_converted_for_asyncpg():
    raw = "postgresql://u:p@ep-cool-1234.us-east-2.aws.neon.tech/neondb?sslmode=require&channel_binding=require"
    assert url(raw) == "postgresql+asyncpg://u:p@ep-cool-1234.us-east-2.aws.neon.tech/neondb?ssl=require"


def test_heroku_style_prefix_is_converted():
    assert url("postgres://u:p@h:5432/db") == "postgresql+asyncpg://u:p@h:5432/db"


def test_already_correct_url_is_unchanged():
    raw = "postgresql+asyncpg://codepilot:pw@localhost:5432/codepilot"
    assert url(raw) == raw
