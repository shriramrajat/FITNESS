"""
SQLAlchemy 2.x database setup.

Provides:
  - engine          : the SQLAlchemy Engine connected to PostgreSQL
  - SessionLocal    : session factory (use via get_db dependency)
  - Base            : declarative base that all ORM models inherit from
  - get_db          : FastAPI dependency that yields a database session
"""

from collections.abc import Generator

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import settings


# ---------------------------------------------------------------------------
# Engine
# ---------------------------------------------------------------------------
# pool_pre_ping=True makes SQLAlchemy test connections before handing them
# out from the pool — recovers gracefully from dropped DB connections.
engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    # echo=True  # Uncomment for SQL query logging during development
)


# ---------------------------------------------------------------------------
# Session factory
# ---------------------------------------------------------------------------
SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    class_=Session,
)


# ---------------------------------------------------------------------------
# Declarative Base
# ---------------------------------------------------------------------------
class Base(DeclarativeBase):
    """All ORM models inherit from this class."""
    pass


# ---------------------------------------------------------------------------
# FastAPI dependency
# ---------------------------------------------------------------------------
def get_db() -> Generator[Session, None, None]:
    """
    Yields a database session for use as a FastAPI dependency.

    Usage in a router:
        def my_endpoint(db: Session = Depends(get_db)):
            ...
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
