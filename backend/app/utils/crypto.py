"""
Crypto helpers:
  - AES-256-GCM encryption/decryption for storing GitHub access tokens
  - HMAC-SHA256 verification for GitHub webhooks
"""

import base64
import hashlib
import hmac
import os

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.config import get_settings

settings = get_settings()


def _get_aes_key() -> bytes:
    """Derive a 32-byte AES key from the hex ENCRYPTION_KEY env var."""
    raw = settings.encryption_key
    if not raw:
        # Dev fallback — never use in production
        return b"\x00" * 32
    key_bytes = bytes.fromhex(raw)
    if len(key_bytes) != 32:
        raise ValueError("ENCRYPTION_KEY must be exactly 32 bytes (64 hex chars)")
    return key_bytes


def encrypt_token(plaintext: str) -> str:
    """
    Encrypt a GitHub access token with AES-256-GCM.
    Returns a base64-encoded string: nonce (12 bytes) + ciphertext.
    """
    key = _get_aes_key()
    aesgcm = AESGCM(key)
    nonce = os.urandom(12)
    ciphertext = aesgcm.encrypt(nonce, plaintext.encode(), None)
    return base64.b64encode(nonce + ciphertext).decode()


def decrypt_token(encrypted: str) -> str:
    """Decrypt an AES-256-GCM encrypted token back to plaintext."""
    key = _get_aes_key()
    aesgcm = AESGCM(key)
    raw = base64.b64decode(encrypted.encode())
    nonce, ciphertext = raw[:12], raw[12:]
    return aesgcm.decrypt(nonce, ciphertext, None).decode()


def verify_github_signature(payload_body: bytes, signature_header: str, secret: str) -> bool:
    """
    Verify the X-Hub-Signature-256 header GitHub sends with every webhook.
    Returns True if the HMAC-SHA256 matches, False otherwise.
    """
    if not signature_header or not signature_header.startswith("sha256="):
        return False

    expected_sig = signature_header[len("sha256="):]
    computed_sig = hmac.new(
        secret.encode(), payload_body, hashlib.sha256
    ).hexdigest()

    # Constant-time comparison prevents timing attacks
    return hmac.compare_digest(computed_sig, expected_sig)
