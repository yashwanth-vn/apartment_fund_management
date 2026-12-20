import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

import app.models  # noqa: F401  (register all models)
from app.api.v1 import (
    apartments,
    payments,
    auth,
    categories,
    contributions,
    expenses,
    houses,
    ledger,
    notices,
    owners,
    reports,
    settlements,
    super_admin,
    uploads,
    users,
)
from app.core.config import settings
from app.core.database import engine

logging.basicConfig(level=logging.INFO)

# The database schema is managed by Alembic: run `alembic upgrade head` before starting.
IS_PRODUCTION = settings.ENVIRONMENT.lower() == "production"

app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.2.0",
    # Interactive API docs only outside production.
    openapi_url=None if IS_PRODUCTION else f"{settings.API_V1_STR}/openapi.json",
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if IS_PRODUCTION:
        response.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
    return response


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Apartment-Context"],
)

for module in (
    auth, users, super_admin, apartments, houses, owners, contributions,
    expenses, categories, settlements, ledger, notices, reports, uploads, payments,
):
    app.include_router(module.router, prefix=settings.API_V1_STR)


@app.get("/health")
async def health():
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"status": "ok"}


DIST = Path(settings.FRONTEND_DIST).resolve() if settings.FRONTEND_DIST else None

if DIST and (DIST / "index.html").is_file():
    # Single-origin deploy: serve the built React app; unknown paths fall back to index.html.
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    async def spa(path: str):
        if path.startswith(settings.API_V1_STR.lstrip("/") + "/"):
            raise HTTPException(status_code=404, detail="Not Found")
        candidate = (DIST / path).resolve()
        if path and candidate.is_file() and candidate.is_relative_to(DIST):
            return FileResponse(candidate)
        return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
else:
    @app.get("/")
    async def root():
        return {"message": "AptKeep - Apartment Maintenance Management API", "docs": "/docs"}
