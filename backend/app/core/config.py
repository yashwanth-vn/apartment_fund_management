from pydantic_settings import BaseSettings
from typing import List

class Settings(BaseSettings):
    PROJECT_NAME: str = "AptKeep Apartment Maintenance Management SaaS"
    API_V1_STR: str = "/api/v1"
    
    # JWT Secrets
    SECRET_KEY: str = "aptkeep_super_secret_jwt_key_2026_change_in_production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 Days

    # Database URL: default SQLite with asyncpg/aiosqlite support
    DATABASE_URL: str = "sqlite+aiosqlite:///./apt_keep.db"

    # Uploads Directory
    UPLOAD_DIR: str = "uploads"

    # Optional Google & Clerk OAuth Settings
    GOOGLE_CLIENT_ID: str = ""
    CLERK_SECRET_KEY: str = ""

    # CORS Origins
    CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        "*"
    ]

    class Config:
        env_file = ".env"
        extra = "ignore"

settings = Settings()
