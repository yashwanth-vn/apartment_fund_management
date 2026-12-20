"""Settings and helpers that matter for hosted deploys (Render + Supabase)."""
from types import SimpleNamespace

from app.api.v1 import auth
from app.core.config import Settings


def url(v: str) -> str:
    return Settings(DATABASE_URL=v, SECRET_KEY="x").DATABASE_URL


def test_supabase_url_is_normalised():
    got = url("postgresql://postgres.ref:pa%40ss@aws-0-ap-south-1.pooler.supabase.com:5432/postgres")
    assert got == "postgresql+asyncpg://postgres.ref:pa%40ss@aws-0-ap-south-1.pooler.supabase.com:5432/postgres?ssl=require"
    assert url("postgres://u:p@db.x.supabase.co:5432/postgres?sslmode=verify-full").endswith("?ssl=verify-full")


def test_other_urls_untouched():
    assert url("sqlite+aiosqlite:///./x.db") == "sqlite+aiosqlite:///./x.db"
    assert url("postgresql+asyncpg://u:p@db:5432/app") == "postgresql+asyncpg://u:p@db:5432/app"


def fake_request(xff: str | None, peer="10.0.0.1"):
    headers = {"x-forwarded-for": xff} if xff is not None else {}
    return SimpleNamespace(headers=headers, client=SimpleNamespace(host=peer))


def test_client_ip_ignores_forged_forwarded_for(monkeypatch):
    monkeypatch.setattr(auth.settings, "TRUSTED_PROXY_HOPS", 1)
    # A client forges "1.1.1.1"; the proxy appends the address it really saw.
    assert auth.client_ip_of(fake_request("1.1.1.1, 203.0.113.9")) == "203.0.113.9"
    assert auth.client_ip_of(fake_request(None)) == "10.0.0.1"
    monkeypatch.setattr(auth.settings, "TRUSTED_PROXY_HOPS", 0)
    assert auth.client_ip_of(fake_request("1.1.1.1")) == "10.0.0.1"
