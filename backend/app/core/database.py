import uuid
import warnings
from urllib.parse import urlsplit

from sqlalchemy import event
from sqlalchemy import exc as sa_exc
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from sqlalchemy.orm import DeclarativeBase

from app.core.config import settings

IS_SQLITE = settings.DATABASE_URL.startswith("sqlite")

if IS_SQLITE:
    # SQLite has no native DECIMAL; MoneyType re-quantizes every value it reads,
    # so the conversion warning is noise for our 2-decimal amounts.
    warnings.filterwarnings("ignore", category=sa_exc.SAWarning, message=r".*Decimal objects natively.*")


def make_engine(url: str):
    is_sqlite = url.startswith("sqlite")
    connect_args: dict = {}
    if is_sqlite:
        connect_args = {"check_same_thread": False}
    elif urlsplit(url).port == 6543:
        # Transaction-mode pooler: no server-side prepared statement reuse.
        connect_args = {
            "statement_cache_size": 0,
            "prepared_statement_name_func": lambda: f"__asyncpg_{uuid.uuid4().hex}__",
        }
    eng = create_async_engine(
        url,
        echo=False,
        pool_pre_ping=not is_sqlite,  # hosted Postgres closes idle connections
        connect_args=connect_args,
    )
    if is_sqlite:
        @event.listens_for(eng.sync_engine, "connect")
        def _sqlite_pragmas(dbapi_conn, _):
            cur = dbapi_conn.cursor()
            cur.execute("PRAGMA foreign_keys=ON")
            cur.close()
    return eng


engine = make_engine(settings.DATABASE_URL)

AsyncSessionLocal = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
    autoflush=False,
)


class Base(DeclarativeBase):
    pass


async def get_db():
    async with AsyncSessionLocal() as session:
        yield session
