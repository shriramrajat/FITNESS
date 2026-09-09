"""
001 initial schema

Revision ID: 001
Revises:
Create Date: 2026-09-08

Creates all 18 tables for the Fitness OS v1 schema.
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

# revision identifiers
revision: str = "001"
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # ── Enable pg_trgm for fuzzy food name search ─────────────────────────────
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    # ── profile ───────────────────────────────────────────────────────────────
    op.create_table(
        "profile",
        sa.Column("id", sa.SmallInteger(), nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("date_of_birth", sa.DateTime(timezone=False), nullable=False),
        sa.Column("sex", sa.String(10), nullable=False),
        sa.Column("height_cm", sa.Numeric(5, 1), nullable=False),
        sa.Column("target_weight_kg", sa.Numeric(5, 2), nullable=False),
        sa.Column("activity_level", sa.String(20), nullable=False),
        sa.Column("primary_goal", sa.String(30), nullable=False),
        sa.Column("training_days_per_week", sa.SmallInteger(), nullable=False),
        sa.Column("workout_preference", sa.String(20), nullable=False),
        sa.Column("daily_calorie_target", sa.Integer(), nullable=False),
        sa.Column("daily_protein_target_g", sa.Integer(), nullable=False),
        sa.Column("daily_water_target_ml", sa.Integer(), nullable=False),
        sa.Column("display_unit", sa.String(10), nullable=False, server_default="'metric'"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("id = 1", name="ck_profile_single_row"),
        sa.CheckConstraint("sex IN ('male', 'female', 'other')", name="ck_profile_sex"),
        sa.CheckConstraint(
            "activity_level IN ('sedentary', 'lightly_active', 'moderately_active', 'very_active', 'extra_active')",
            name="ck_profile_activity_level",
        ),
        sa.CheckConstraint(
            "primary_goal IN ('fat_loss', 'muscle_gain', 'body_recomposition', 'maintenance')",
            name="ck_profile_primary_goal",
        ),
        sa.CheckConstraint("training_days_per_week BETWEEN 1 AND 7", name="ck_profile_training_days"),
        sa.CheckConstraint(
            "workout_preference IN ('bodyweight', 'weights', 'mixed')",
            name="ck_profile_workout_preference",
        ),
        sa.CheckConstraint("display_unit IN ('metric', 'imperial')", name="ck_profile_display_unit"),
    )

    # ── exercise_category ─────────────────────────────────────────────────────
    op.create_table(
        "exercise_category",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(50), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name", name="uq_exercise_category_name"),
    )

    # ── exercise ──────────────────────────────────────────────────────────────
    op.create_table(
        "exercise",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("category_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("exercise_type", sa.String(20), nullable=False),
        sa.Column("is_unilateral", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("default_rest_seconds", sa.SmallInteger(), nullable=True),
        sa.Column("instructions", sa.Text(), nullable=True),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("name", name="uq_exercise_name"),
        sa.ForeignKeyConstraint(["category_id"], ["exercise_category.id"], ondelete="RESTRICT"),
        sa.CheckConstraint(
            "exercise_type IN ('weighted', 'bodyweight', 'bodyweight_weighted', 'timed', 'cardio')",
            name="ck_exercise_type",
        ),
    )
    op.create_index("ix_exercise_name", "exercise", ["name"])
    op.create_index("ix_exercise_category_id", "exercise", ["category_id"])
    op.create_index("ix_exercise_is_archived", "exercise", ["is_archived"])

    # ── workout_plan ──────────────────────────────────────────────────────────
    op.create_table(
        "workout_plan",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("TRUE")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
    )

    # ── workout_plan_exercise ─────────────────────────────────────────────────
    op.create_table(
        "workout_plan_exercise",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("plan_id", sa.Integer(), nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("position", sa.SmallInteger(), nullable=False),
        sa.Column("target_sets", sa.SmallInteger(), nullable=True),
        sa.Column("target_reps", sa.SmallInteger(), nullable=True),
        sa.Column("target_weight_kg", sa.Numeric(6, 2), nullable=True),
        sa.Column("target_rest_seconds", sa.SmallInteger(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["plan_id"], ["workout_plan.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercise.id"], ondelete="RESTRICT"),
        sa.UniqueConstraint("plan_id", "position", name="uq_plan_exercise_position"),
    )

    # ── workout_session ───────────────────────────────────────────────────────
    op.create_table(
        "workout_session",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("plan_id", sa.Integer(), nullable=True),
        sa.Column("name", sa.String(100), nullable=True),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("ended_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["plan_id"], ["workout_plan.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_workout_session_date", "workout_session", ["date"])

    # ── workout_set ───────────────────────────────────────────────────────────
    op.create_table(
        "workout_set",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("session_id", sa.Integer(), nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("set_number", sa.SmallInteger(), nullable=False),
        sa.Column("weight_kg", sa.Numeric(6, 2), nullable=True),
        sa.Column("bodyweight_kg", sa.Numeric(5, 2), nullable=True),
        sa.Column("reps", sa.SmallInteger(), nullable=True),
        sa.Column("duration_seconds", sa.Integer(), nullable=True),
        sa.Column("rpe", sa.Numeric(3, 1), nullable=True),
        sa.Column("is_warmup", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["session_id"], ["workout_session.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercise.id"], ondelete="RESTRICT"),
        sa.CheckConstraint("rpe IS NULL OR (rpe >= 1.0 AND rpe <= 10.0)", name="ck_workout_set_rpe"),
        sa.CheckConstraint("weight_kg IS NULL OR weight_kg > 0", name="ck_workout_set_weight_positive"),
    )
    op.create_index("ix_workout_set_session_exercise", "workout_set", ["session_id", "exercise_id", "set_number"])
    op.create_index("ix_workout_set_exercise_logged", "workout_set", ["exercise_id", "logged_at"])

    # ── personal_record ───────────────────────────────────────────────────────
    op.create_table(
        "personal_record",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("exercise_id", sa.Integer(), nullable=False),
        sa.Column("pr_type", sa.String(25), nullable=False),
        sa.Column("value", sa.Numeric(10, 2), nullable=False),
        sa.Column("set_id", sa.BigInteger(), nullable=True),
        sa.Column("achieved_on", sa.DateTime(timezone=False), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["exercise_id"], ["exercise.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["set_id"], ["workout_set.id"], ondelete="SET NULL"),
        sa.UniqueConstraint("exercise_id", "pr_type", name="uq_personal_record"),
        sa.CheckConstraint(
            "pr_type IN ('max_weight_kg', 'max_reps', 'max_volume_kg', 'max_duration_seconds')",
            name="ck_pr_type",
        ),
    )

    # ── food ──────────────────────────────────────────────────────────────────
    op.create_table(
        "food",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(150), nullable=False),
        sa.Column("brand", sa.String(100), nullable=True),
        sa.Column("serving_size_g", sa.Numeric(7, 2), nullable=False),
        sa.Column("serving_description", sa.String(50), nullable=True),
        sa.Column("calories_per_100g", sa.Numeric(7, 2), nullable=False),
        sa.Column("protein_per_100g", sa.Numeric(6, 2), nullable=False),
        sa.Column("carbs_per_100g", sa.Numeric(6, 2), nullable=False),
        sa.Column("fat_per_100g", sa.Numeric(6, 2), nullable=False),
        sa.Column("fiber_per_100g", sa.Numeric(6, 2), nullable=True),
        sa.Column("is_favourite", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
    )
    # GIN trigram index for fuzzy food name search - requires pg_trgm extension.
    op.execute("CREATE INDEX ix_food_name_trgm ON food USING gin (name gin_trgm_ops)")
    op.create_index("ix_food_is_archived", "food", ["is_archived"])

    # ── meal ──────────────────────────────────────────────────────────────────
    op.create_table(
        "meal",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("meal_type", sa.String(20), nullable=False),
        sa.Column("name", sa.String(100), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout')",
            name="ck_meal_type",
        ),
    )
    op.create_index("ix_meal_date", "meal", ["date"])

    # ── meal_item ─────────────────────────────────────────────────────────────
    op.create_table(
        "meal_item",
        sa.Column("id", sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column("meal_id", sa.Integer(), nullable=False),
        sa.Column("food_id", sa.Integer(), nullable=True),
        sa.Column("quantity_g", sa.Numeric(7, 2), nullable=False),
        sa.Column("snapshot_calories", sa.Numeric(7, 2), nullable=False),
        sa.Column("snapshot_protein_g", sa.Numeric(6, 2), nullable=False),
        sa.Column("snapshot_carbs_g", sa.Numeric(6, 2), nullable=False),
        sa.Column("snapshot_fat_g", sa.Numeric(6, 2), nullable=False),
        sa.Column("snapshot_fiber_g", sa.Numeric(6, 2), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["meal_id"], ["meal.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["food_id"], ["food.id"], ondelete="SET NULL"),
    )
    op.create_index("ix_meal_item_meal_id", "meal_item", ["meal_id"])

    # ── quick_meal ────────────────────────────────────────────────────────────
    op.create_table(
        "quick_meal",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("name", sa.String(100), nullable=False),
        sa.Column("meal_type", sa.String(20), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout')",
            name="ck_quick_meal_type",
        ),
    )

    # ── quick_meal_item ───────────────────────────────────────────────────────
    op.create_table(
        "quick_meal_item",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("quick_meal_id", sa.Integer(), nullable=False),
        sa.Column("food_id", sa.Integer(), nullable=False),
        sa.Column("quantity_g", sa.Numeric(7, 2), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.ForeignKeyConstraint(["quick_meal_id"], ["quick_meal.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["food_id"], ["food.id"], ondelete="RESTRICT"),
    )

    # ── weight_entry ──────────────────────────────────────────────────────────
    op.create_table(
        "weight_entry",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("weight_kg", sa.Numeric(5, 2), nullable=False),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("weight_kg > 0", name="ck_weight_entry_positive"),
    )
    op.create_index("ix_weight_entry_date_logged", "weight_entry", ["date", "logged_at"])

    # ── body_measurement ──────────────────────────────────────────────────────
    op.create_table(
        "body_measurement",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("waist_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("chest_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("hips_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("left_arm_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("right_arm_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("left_thigh_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("right_thigh_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("neck_cm", sa.Numeric(5, 1), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_body_measurement_date", "body_measurement", ["date"])

    # ── recovery_log ──────────────────────────────────────────────────────────
    op.create_table(
        "recovery_log",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("sleep_duration_minutes", sa.SmallInteger(), nullable=True),
        sa.Column("sleep_quality", sa.SmallInteger(), nullable=True),
        sa.Column("energy_score", sa.SmallInteger(), nullable=True),
        sa.Column("soreness_score", sa.SmallInteger(), nullable=True),
        sa.Column("stress_score", sa.SmallInteger(), nullable=True),
        sa.Column("mood_score", sa.SmallInteger(), nullable=True),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("date", name="uq_recovery_log_date"),
        sa.CheckConstraint("sleep_quality IS NULL OR sleep_quality BETWEEN 1 AND 5", name="ck_sleep_quality"),
        sa.CheckConstraint("energy_score IS NULL OR energy_score BETWEEN 1 AND 10", name="ck_energy_score"),
        sa.CheckConstraint("soreness_score IS NULL OR soreness_score BETWEEN 1 AND 10", name="ck_soreness_score"),
        sa.CheckConstraint("stress_score IS NULL OR stress_score BETWEEN 1 AND 10", name="ck_stress_score"),
        sa.CheckConstraint("mood_score IS NULL OR mood_score BETWEEN 1 AND 10", name="ck_mood_score"),
    )
    op.create_index("ix_recovery_log_date", "recovery_log", ["date"])

    # ── water_log ─────────────────────────────────────────────────────────────
    op.create_table(
        "water_log",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("amount_ml", sa.SmallInteger(), nullable=False),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.CheckConstraint("amount_ml > 0", name="ck_water_log_positive"),
    )
    op.create_index("ix_water_log_date", "water_log", ["date"])

    # ── activity_log ──────────────────────────────────────────────────────────
    op.create_table(
        "activity_log",
        sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
        sa.Column("date", sa.DateTime(timezone=False), nullable=False),
        sa.Column("steps", sa.Integer(), nullable=True),
        sa.Column("active_minutes", sa.SmallInteger(), nullable=True),
        sa.Column("source", sa.String(50), nullable=True),
        sa.Column("logged_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("date", name="uq_activity_log_date"),
    )
    op.create_index("ix_activity_log_date", "activity_log", ["date"])


def downgrade() -> None:
    # Drop in reverse dependency order.
    op.drop_table("activity_log")
    op.drop_table("water_log")
    op.drop_table("recovery_log")
    op.drop_table("body_measurement")
    op.drop_table("weight_entry")
    op.drop_table("quick_meal_item")
    op.drop_table("quick_meal")
    op.drop_table("meal_item")
    op.drop_table("meal")
    op.drop_table("food")
    op.drop_table("personal_record")
    op.drop_table("workout_set")
    op.drop_table("workout_session")
    op.drop_table("workout_plan_exercise")
    op.drop_table("workout_plan")
    op.drop_table("exercise")
    op.drop_table("exercise_category")
    op.drop_table("profile")
