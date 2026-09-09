"""
ORM model package.

Import all models here so that:
  1. Alembic env.py can import a single symbol (Base) and discover all tables.
  2. Application code that needs model classes can import from this package.
"""

# Ensure Base is importable from this package
from app.database import Base  # noqa: F401

# Import every model module so their classes register on Base.metadata.
# Order matters only if models use server_default or other DB-side features
# that reference other tables — FK declarations in SQLAlchemy are lazy, so
# import order does not affect FK resolution.
from app.models import (  # noqa: F401
    activity,
    body,
    nutrition,
    profile,
    recovery,
    workout,
)
