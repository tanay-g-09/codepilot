"""
pytest configuration and shared fixtures.

The environment variables are set at import time (before any `app` module is
imported) because several modules read their settings once, when first imported.
"""

import os

_TEST_ENV = {
    "DATABASE_URL": "postgresql+asyncpg://test:test@localhost/codepilot_test",
    "REDIS_URL": "redis://localhost:6379/15",
    "GITHUB_CLIENT_ID": "test_client_id",
    "GITHUB_CLIENT_SECRET": "test_client_secret",
    "GITHUB_WEBHOOK_SECRET": "test_webhook_secret",
    "JWT_SECRET_KEY": "test_jwt_secret_key_for_testing_only",
    "GEMINI_API_KEY": "",
    "ENCRYPTION_KEY": "0" * 64,  # 32 zero bytes as hex — fine for tests only
}
for _key, _value in _TEST_ENV.items():
    os.environ[_key] = _value

import pytest  # noqa: E402

from app.config import get_settings  # noqa: E402


@pytest.fixture(autouse=True)
def _fresh_settings():
    """Make sure every test sees the test settings, never a developer's real .env."""
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()
