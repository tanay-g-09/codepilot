"""
Authentication router.
Handles the GitHub OAuth callback, user upsert, and JWT issuance.
"""

import logging

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import get_settings
from app.database import get_db
from app.middleware.auth_middleware import CurrentUser
from app.models.user import User
from app.utils.crypto import encrypt_token
from app.utils.jwt import create_access_token, create_refresh_token

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/auth", tags=["auth"])
settings = get_settings()

GITHUB_TOKEN_URL = "https://github.com/login/oauth/access_token"
GITHUB_USER_URL = "https://api.github.com/user"


class GitHubCallbackRequest(BaseModel):
    code: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class UserResponse(BaseModel):
    id: str
    github_id: str
    username: str
    email: str | None
    avatar_url: str | None


@router.post("/github", response_model=TokenResponse)
async def github_oauth_callback(
    body: GitHubCallbackRequest,
    db: AsyncSession = Depends(get_db),
) -> TokenResponse:
    """
    Exchange a GitHub OAuth code for a CodePilot JWT.
    Called by the frontend after GitHub redirects back with ?code=xxx.
    """
    # ── 1. Exchange code for GitHub access token ──────────────────────────────
    async with httpx.AsyncClient(timeout=15) as client:
        token_response = await client.post(
            GITHUB_TOKEN_URL,
            headers={"Accept": "application/json"},
            data={
                "client_id": settings.github_client_id,
                "client_secret": settings.github_client_secret,
                "code": body.code,
            },
        )

    if token_response.status_code != 200:
        logger.error("GitHub token exchange failed: %s", token_response.text)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to exchange GitHub OAuth code.",
        )

    token_data = token_response.json()
    github_access_token = token_data.get("access_token")
    if not github_access_token:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"GitHub returned no access_token: {token_data}",
        )

    # ── 2. Fetch GitHub user profile ──────────────────────────────────────────
    async with httpx.AsyncClient(timeout=10) as client:
        user_response = await client.get(
            GITHUB_USER_URL,
            headers={"Authorization": f"token {github_access_token}"},
        )

    if user_response.status_code != 200:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Failed to fetch GitHub user profile.",
        )

    github_user = user_response.json()

    # ── 3. Upsert user in database ────────────────────────────────────────────
    result = await db.execute(
        select(User).where(User.github_id == str(github_user["id"]))
    )
    user = result.scalar_one_or_none()

    encrypted_token = encrypt_token(github_access_token)

    if user is None:
        user = User(
            github_id=str(github_user["id"]),
            username=github_user["login"],
            email=github_user.get("email"),
            avatar_url=github_user.get("avatar_url"),
            access_token_encrypted=encrypted_token,
        )
        db.add(user)
    else:
        user.username = github_user["login"]
        user.email = github_user.get("email")
        user.avatar_url = github_user.get("avatar_url")
        user.access_token_encrypted = encrypted_token

    await db.commit()
    await db.refresh(user)

    # ── 4. Issue JWT tokens ───────────────────────────────────────────────────
    token_payload = {"sub": str(user.id), "github_id": user.github_id, "username": user.username}
    access_token = create_access_token(token_payload)
    refresh_token = create_refresh_token(token_payload)

    logger.info("User %s authenticated via GitHub OAuth.", user.username)
    return TokenResponse(access_token=access_token, refresh_token=refresh_token)


@router.get("/me", response_model=UserResponse)
async def get_current_user_profile(current_user: CurrentUser) -> UserResponse:
    """Return the authenticated user's profile."""
    return UserResponse(
        id=str(current_user.id),
        github_id=current_user.github_id,
        username=current_user.username,
        email=current_user.email,
        avatar_url=current_user.avatar_url,
    )
