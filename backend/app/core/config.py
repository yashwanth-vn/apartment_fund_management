import logging
import secrets
from typing import Annotated, List
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict

logger = logging.getLogger("aptkeep.config")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    PROJECT_NAME: str = "AptKeep Apartment Maintenance Management SaaS"
    API_V1_STR: str = "/api/v1"

    # "development" or "production". Production refuses to start without a real SECRET_KEY.
    ENVIRONMENT: str = "development"

    # JWT. Must be set via environment/.env in production.
    SECRET_KEY: str = ""
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 12  # 12 hours

    DATABASE_URL: str = "sqlite+aiosqlite:///./apt_keep.db"

    MAX_UPLOAD_BYTES: int = 5 * 1024 * 1024  # 5 MB

    # Built frontend (Vite dist) to serve from the same origin, e.g. on Render. Empty = API only.
    FRONTEND_DIST: str = ""

    # Number of reverse proxies in front of the app that append to X-Forwarded-For
    # (Render: 1). Used to find the real client IP for login throttling; 0 = use the socket peer.
    TRUSTED_PROXY_HOPS: int = 0

    # Comma-separated list in .env, e.g. CORS_ORIGINS=http://localhost:3000,https://app.example.com
    CORS_ORIGINS: Annotated[List[str], NoDecode] = ["http://localhost:3000", "http://127.0.0.1:3000"]

    # Login brute-force protection
    LOGIN_MAX_ATTEMPTS: int = 5
    LOGIN_LOCKOUT_SECONDS: int = 300

    # Initial super admin created by seed.py when none exists
    SUPERADMIN_EMAIL: str = "superadmin@aptkeep.com"
    SUPERADMIN_PASSWORD: str = ""

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def split_origins(cls, v):
        if isinstance(v, str) and not v.strip().startswith("["):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    @field_validator("DATABASE_URL", mode="after")
    @classmethod
    def normalise_database_url(cls, v: str) -> str:
        """Accept the plain postgres:// strings that Supabase/Render/Heroku hand out."""
        v = v.strip()
        for prefix in ("postgres://", "postgresql://"):
            if v.startswith(prefix):
                v = "postgresql+asyncpg://" + v[len(prefix):]
        if v.startswith("postgresql+asyncpg://"):
            parts = urlsplit(v)
            query = dict(parse_qsl(parts.query))
            # asyncpg uses ssl=..., not libpq's sslmode=...
            if "sslmode" in query:
                query.setdefault("ssl", query.pop("sslmode"))
            if (parts.hostname or "").endswith((".supabase.com", ".supabase.co")):
                query.setdefault("ssl", "require")
            v = urlunsplit(parts._replace(query=urlencode(query)))
        return v

    @model_validator(mode="after")
    def check_secret(self):
        if not self.SECRET_KEY:
            if self.ENVIRONMENT.lower() == "production":
                raise ValueError("SECRET_KEY must be set when ENVIRONMENT=production")
            self.SECRET_KEY = secrets.token_urlsafe(48)
            logger.warning(
                "SECRET_KEY not set: using a random key for this process. "
                "All sessions will be invalidated on restart. Set SECRET_KEY in .env."
            )
        if "*" in self.CORS_ORIGINS:
            raise ValueError("CORS_ORIGINS must list explicit origins; '*' is not allowed with credentials")
        return self


settings = Settings()
