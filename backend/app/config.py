"""
Central application configuration.

Reads settings from environment variables, falling back to a .env file
in the backend directory via python-dotenv.
"""

from pathlib import Path

from dotenv import load_dotenv
from pydantic import field_validator
from pydantic_settings import BaseSettings  # pydantic v2 way

# Explicitly load the .env file sitting next to the backend/ folder root.
_ENV_FILE = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_ENV_FILE)


class Settings(BaseSettings):
    """Application settings sourced from environment variables / .env."""

    # ------------------------------------------------------------------
    # Database
    # ------------------------------------------------------------------
    DATABASE_URL: str

    @field_validator("DATABASE_URL")
    @classmethod
    def database_url_must_be_postgres(cls, v: str) -> str:
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if not v.startswith("postgresql"):
            raise ValueError(
                "DATABASE_URL must be a PostgreSQL connection string "
                "(starts with 'postgresql://' or 'postgresql+psycopg2://')"
            )
        return v

    # ------------------------------------------------------------------
    # App
    # ------------------------------------------------------------------
    APP_TITLE: str = "Fitness OS"
    APP_VERSION: str = "0.1.0"

    # Comma-separated origins allowed for CORS.
    CORS_ORIGINS: str = "http://localhost:3000"

    @property
    def cors_origins_list(self) -> list[str]:
        origins = []
        for o in self.CORS_ORIGINS.split(","):
            cleaned = o.strip().rstrip("/")
            if cleaned:
                origins.append(cleaned)
        return origins or ["*"]

    model_config = {"env_file": str(_ENV_FILE), "extra": "ignore"}


# Single shared instance — import this everywhere.
settings = Settings()
