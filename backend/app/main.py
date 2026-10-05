"""
Fitness OS — FastAPI application entrypoint.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import profile as profile_router
from app.routers import exercise as exercise_router
from app.routers import workout_plan as workout_plan_router
from app.routers import workout_template as workout_template_router
from app.routers import workout_session as workout_session_router
from app.routers import workout_set as workout_set_router
from app.routers import workout_history as workout_history_router
from app.routers import personal_record as personal_record_router
from app.routers import nutrition as nutrition_router
from app.routers import recovery as recovery_router
from app.routers import water as water_router
from app.routers import activity as activity_router
from app.routers import health_summary as health_summary_router
from app.routers import weight as weight_router
from app.routers import body_measurements as body_measurements_router
from app.routers import progress as progress_router
from app.routers import today as today_router
from app.routers import analytics as analytics_router


from pathlib import Path
from app.database import Base, engine


def run_migrations() -> None:
    """Safely apply outstanding Alembic migrations on startup."""
    try:
        from alembic.config import Config
        from alembic import command
        backend_dir = Path(__file__).resolve().parent.parent
        ini_path = backend_dir / "alembic.ini"
        if ini_path.exists():
            alembic_cfg = Config(str(ini_path))
            alembic_cfg.set_main_option("sqlalchemy.url", settings.DATABASE_URL)
            command.upgrade(alembic_cfg, "head")
            print("Alembic migrations applied successfully.")
    except Exception as e:
        print(f"Alembic migration warning: {e}")


def create_app() -> FastAPI:
    run_migrations()
    Base.metadata.create_all(bind=engine)
    try:
        from scripts.seed_exercises import seed_foundation_templates
        from app.database import SessionLocal
        db = SessionLocal()
        try:
            seed_foundation_templates(db)
        finally:
            db.close()
    except Exception as e:
        print(f"Seed warning: {e}")

    try:
        from scripts.seed_profile import seed_default_profile
        from app.database import SessionLocal
        db = SessionLocal()
        try:
            seed_default_profile(db)
        finally:
            db.close()
    except Exception as e:
        print(f"Profile seed warning: {e}")

    app = FastAPI(
        title=settings.APP_TITLE,
        version=settings.APP_VERSION,
        description="Personal Fitness OS — tracking, analytics, and intelligence.",
    )

    # ── CORS ──────────────────────────────────────────────────────────────────
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ── Routes ────────────────────────────────────────────────────────────────

    @app.get("/health", tags=["Health"])
    def health_check() -> dict[str, str]:
        """Liveness probe. Returns 200 OK when the API is running."""
        return {"status": "ok"}

    # Phase 2: Profile API
    app.include_router(
        profile_router.router,
        prefix="/api/profile",
        tags=["Profile"],
    )

    # Phase 3A: Exercise APIs
    app.include_router(
        exercise_router.router,
        prefix="/api",
        tags=["Exercise Library"],
    )

    # Phase 3B: Workout Domain APIs
    app.include_router(
        workout_plan_router.router,
        prefix="/api/workout-plans",
        tags=["Workout Plans"],
    )
    app.include_router(
        workout_template_router.router,
        prefix="/api/workout-templates",
        tags=["Workout Templates"],
    )
    app.include_router(
        workout_session_router.router,
        prefix="/api/workout-sessions",
        tags=["Workout Sessions"],
    )
    app.include_router(
        workout_set_router.router,
        prefix="/api",
        tags=["Workout Sets"],
    )
    app.include_router(
        workout_history_router.router,
        prefix="/api",
        tags=["Workout History"],
    )
    app.include_router(
        personal_record_router.router,
        prefix="/api",
        tags=["Personal Records"],
    )

    # Phase 4: Nutrition Domain APIs
    app.include_router(
        nutrition_router.router,
        prefix="/api",
        tags=["Nutrition"],
    )

    # Phase 5: Recovery, Water, Activity
    app.include_router(
        recovery_router.router,
        prefix="/api/recovery",
        tags=["Recovery"],
    )
    app.include_router(
        water_router.router,
        prefix="/api/water",
        tags=["Water"],
    )
    app.include_router(
        activity_router.router,
        prefix="/api/activity",
        tags=["Activity"],
    )
    app.include_router(
        health_summary_router.router,
        prefix="/api/health",
        tags=["Health Summary"],
    )

    # Phase 6: Body Tracking + Progress Analytics
    app.include_router(
        weight_router.router,
        prefix="/api/weight",
        tags=["Weight Tracking"],
    )
    app.include_router(
        body_measurements_router.router,
        prefix="/api/body-measurements",
        tags=["Body Measurements"],
    )
    app.include_router(
        progress_router.router,
        prefix="/api/progress",
        tags=["Progress Analytics"],
    )

    # Phase 7: Today Dashboard + Daily Check-in
    app.include_router(
        today_router.router,
        prefix="/api/today",
        tags=["Today Dashboard"],
    )

    # Phase 9: Analytics + ChatGPT Export
    app.include_router(
        analytics_router.router,
        prefix="/api/analytics",
        tags=["Analytics"],
    )

    return app


app = create_app()
