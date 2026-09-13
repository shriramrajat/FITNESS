"""add workout templates and plan template links

Revision ID: 002
Revises: 001
Create Date: 2026-09-13
"""

from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '002'
down_revision: Union[str, None] = '001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    # ── workout_template ──────────────────────────────────────────────────────
    if "workout_template" not in tables:
        op.create_table(
            "workout_template",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("name", sa.String(length=100), nullable=False),
            sa.Column("template_type", sa.String(length=20), nullable=False),
            sa.Column("description", sa.Text(), nullable=True),
            sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("TRUE")),
            sa.Column("is_system", sa.Boolean(), nullable=False, server_default=sa.text("FALSE")),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
            sa.PrimaryKeyConstraint("id"),
            sa.CheckConstraint(
                "template_type IN ('warmup', 'cooldown')",
                name="ck_template_type",
            ),
        )
        op.create_index("ix_workout_template_type", "workout_template", ["template_type"])
        op.create_index("ix_workout_template_is_active", "workout_template", ["is_active"])

    # ── workout_template_item ─────────────────────────────────────────────────
    if "workout_template_item" not in tables:
        op.create_table(
            "workout_template_item",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("template_id", sa.Integer(), nullable=False),
            sa.Column("exercise_id", sa.Integer(), nullable=False),
            sa.Column("position", sa.SmallInteger(), nullable=False),
            sa.Column("sets", sa.SmallInteger(), nullable=True, server_default=sa.text("1")),
            sa.Column("reps", sa.SmallInteger(), nullable=True),
            sa.Column("duration_seconds", sa.Integer(), nullable=True),
            sa.Column("instruction", sa.Text(), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.PrimaryKeyConstraint("id"),
            sa.ForeignKeyConstraint(["template_id"], ["workout_template.id"], ondelete="CASCADE"),
            sa.ForeignKeyConstraint(["exercise_id"], ["exercise.id"], ondelete="RESTRICT"),
            sa.UniqueConstraint("template_id", "position", name="uq_template_item_position"),
        )

    # ── workout_plan columns ──────────────────────────────────────────────────
    if "workout_plan" in tables:
        plan_cols = [c["name"] for c in inspector.get_columns("workout_plan")]

        if "warmup_template_id" not in plan_cols:
            op.add_column("workout_plan", sa.Column("warmup_template_id", sa.Integer(), nullable=True))
            op.create_foreign_key(
                "fk_workout_plan_warmup_template_id",
                "workout_plan",
                "workout_template",
                ["warmup_template_id"],
                ["id"],
                ondelete="SET NULL",
            )

        if "cooldown_template_id" not in plan_cols:
            op.add_column("workout_plan", sa.Column("cooldown_template_id", sa.Integer(), nullable=True))
            op.create_foreign_key(
                "fk_workout_plan_cooldown_template_id",
                "workout_plan",
                "workout_template",
                ["cooldown_template_id"],
                ["id"],
                ondelete="SET NULL",
            )


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()

    if "workout_plan" in tables:
        plan_cols = [c["name"] for c in inspector.get_columns("workout_plan")]
        if "cooldown_template_id" in plan_cols:
            op.drop_constraint("fk_workout_plan_cooldown_template_id", "workout_plan", type_="foreignkey")
            op.drop_column("workout_plan", "cooldown_template_id")
        if "warmup_template_id" in plan_cols:
            op.drop_constraint("fk_workout_plan_warmup_template_id", "workout_plan", type_="foreignkey")
            op.drop_column("workout_plan", "warmup_template_id")

    if "workout_template_item" in tables:
        op.drop_table("workout_template_item")
    if "workout_template" in tables:
        op.drop_table("workout_template")
