"""
CodePilot AI — FastAPI application entry point.
Registers routers, middleware, CORS, and startup/shutdown lifecycle hooks.
"""

import logging
import time
import uuid

import structlog
from fastapi import FastAPI, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.routers import analyses, auth, insights, pull_requests, repositories, webhooks

# ── Logging setup ─────────────────────────────────────────────────────────────
structlog.configure(
    processors=[
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.stdlib.add_log_level,
        structlog.processors.JSONRenderer(),
    ],
    wrapper_class=structlog.make_filtering_bound_logger(logging.INFO),
)
logger = structlog.get_logger()

settings = get_settings()

# ── App ───────────────────────────────────────────────────────────────────────
app = FastAPI(
    title="CodePilot AI",
    description="AI-Powered Code Review and Engineering Intelligence Platform",
    version="1.0.0",
    docs_url="/docs" if not settings.is_production else None,
    redoc_url="/redoc" if not settings.is_production else None,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request ID + timing middleware ────────────────────────────────────────────
@app.middleware("http")
async def add_request_metadata(request: Request, call_next) -> Response:
    request_id = str(uuid.uuid4())
    start_time = time.perf_counter()
    request.state.request_id = request_id

    response = await call_next(request)

    duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time"] = f"{duration_ms}ms"

    logger.info(
        "request",
        method=request.method,
        path=request.url.path,
        status_code=response.status_code,
        duration_ms=duration_ms,
        request_id=request_id,
    )
    return response


# ── Global error handler ──────────────────────────────────────────────────────
@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    logger.error("Unhandled exception", error=str(exc), path=request.url.path)
    return JSONResponse(
        status_code=500,
        content={
            "data": None,
            "error": "An internal server error occurred.",
            "meta": {"request_id": getattr(request.state, "request_id", None)},
        },
    )


# ── Routers ───────────────────────────────────────────────────────────────────
API_PREFIX = "/api/v1"

app.include_router(auth.router, prefix=API_PREFIX)
app.include_router(repositories.router, prefix=API_PREFIX)
app.include_router(pull_requests.router, prefix=API_PREFIX)
app.include_router(analyses.router, prefix=API_PREFIX)
app.include_router(insights.router, prefix=API_PREFIX)
app.include_router(webhooks.router, prefix=API_PREFIX)


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
async def health_check() -> dict:
    return {"status": "ok", "version": "1.0.0"}


# ── Startup / shutdown ────────────────────────────────────────────────────────
@app.on_event("startup")
async def on_startup() -> None:
    logger.info("CodePilot API starting up", env=settings.app_env, analysis_mode=settings.analysis_mode)
    if settings.analysis_mode == "inline":
        await _fail_interrupted_analyses()


async def _fail_interrupted_analyses() -> None:
    """Inline analyses die with the server. Anything still pending/running at startup can never finish."""
    from sqlalchemy import update

    from app.database import AsyncSessionLocal
    from app.models.pr_models import PRAnalysis

    try:
        async with AsyncSessionLocal() as db:
            result = await db.execute(
                update(PRAnalysis)
                .where(PRAnalysis.status.in_(["pending", "running"]))
                .values(status="failed", error_message="Interrupted by a server restart. Click Re-run Analysis.")
            )
            await db.commit()
            if result.rowcount:
                logger.warning("Marked interrupted analyses as failed", count=result.rowcount)
    except Exception as exc:  # noqa: BLE001 — never block startup on this clean-up
        logger.error("Could not clean up interrupted analyses", error=str(exc))


@app.on_event("shutdown")
async def on_shutdown() -> None:
    logger.info("CodePilot API shutting down")
