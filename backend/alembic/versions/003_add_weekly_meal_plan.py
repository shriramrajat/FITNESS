"""add weekly meal plan option table

Revision ID: 003
Revises: 002
Create Date: 2026-10-02
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = "003"
down_revision: Union[str, None] = "002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    if "weekly_meal_plan_option" not in tables:
        op.create_table(
            "weekly_meal_plan_option",
            sa.Column("id", sa.Integer(), autoincrement=True, nullable=False),
            sa.Column("weekday", sa.SmallInteger(), nullable=False),
            sa.Column("slot_key", sa.String(20), nullable=False),
            sa.Column("option_key", sa.String(1), nullable=False),
            sa.Column("quick_meal_id", sa.Integer(), nullable=True),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.text("NOW()")),
            sa.PrimaryKeyConstraint("id"),
            sa.UniqueConstraint("weekday", "slot_key", "option_key", name="uq_weekly_plan_weekday_slot_option"),
            sa.CheckConstraint("weekday BETWEEN 0 AND 6", name="ck_weekly_plan_weekday"),
            sa.CheckConstraint("slot_key IN ('main_meal_1', 'short_meal', 'dinner')", name="ck_weekly_plan_slot_key"),
            sa.CheckConstraint("option_key IN ('A', 'B', 'C')", name="ck_weekly_plan_option_key"),
            sa.ForeignKeyConstraint(["quick_meal_id"], ["quick_meal.id"], ondelete="SET NULL", name="fk_weekly_plan_quick_meal"),
        )
        op.create_index("ix_weekly_plan_weekday", "weekly_meal_plan_option", ["weekday"])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = inspector.get_table_names()
    if "weekly_meal_plan_option" in tables:
        op.drop_index("ix_weekly_plan_weekday", table_name="weekly_meal_plan_option")
        op.drop_table("weekly_meal_plan_option")
