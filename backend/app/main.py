import logging
import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text

import app.models  # noqa: F401  (register all models)
from app.api.v1 import (
    apartments,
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
app = FastAPI(
    title=settings.PROJECT_NAME,
    version="1.1.0",
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Apartment-Context"],
)

os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

for module in (
    auth, users, super_admin, apartments, houses, owners, contributions,
    expenses, categories, settlements, ledger, notices, reports, uploads,
):
    app.include_router(module.router, prefix=settings.API_V1_STR)


@app.get("/")
async def root():
    return {"message": "AptKeep - Apartment Maintenance Management API", "docs": "/docs"}


@app.get("/health")
async def health():
    async with engine.connect() as conn:
        await conn.execute(text("SELECT 1"))
    return {"status": "ok"}
