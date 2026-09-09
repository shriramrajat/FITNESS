"""
Nutrition models.

Tables:
  food
  meal
  meal_item       (contains macro snapshots - historical integrity)
  quick_meal
  quick_meal_item
"""
import datetime
from decimal import Decimal

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    Numeric,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


class Food(Base):
    """
    Personal food library.  All macros stored per 100g - derive per-serving at query time.

    is_archived replaces hard-delete.  Archived foods:
      - Are hidden from search results.
      - Remain in DB so historical meal_item.food_id references stay valid.
      - Still have their data visible in meal history queries.

    quick_meal_item.food_id uses ON DELETE RESTRICT — you cannot archive a food
    that is still referenced by an active quick meal template (enforce at API layer).
    """

    __tablename__ = "food"

    __table_args__ = (
        Index("ix_food_name_trgm", "name", postgresql_using="gin",
              postgresql_ops={"name": "gin_trgm_ops"}),
        Index("ix_food_is_archived", "is_archived"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(150), nullable=False)
    brand: Mapped[str | None] = mapped_column(String(100), nullable=True)
    serving_size_g: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    serving_description: Mapped[str | None] = mapped_column(String(50), nullable=True)
    # Per-100g base — multiply by quantity_g / 100 at query time.
    calories_per_100g: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    protein_per_100g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    carbs_per_100g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    fat_per_100g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    fiber_per_100g: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)
    is_favourite: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    meal_items: Mapped[list["MealItem"]] = relationship("MealItem", back_populates="food")
    quick_meal_items: Mapped[list["QuickMealItem"]] = relationship(
        "QuickMealItem", back_populates="food"
    )

    def __repr__(self) -> str:
        return f"<Food name={self.name!r}>"


class Meal(Base):
    __tablename__ = "meal"

    __table_args__ = (
        CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout')",
            name="ck_meal_type",
        ),
        Index("ix_meal_date", "date"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    # Client-supplied local calendar date.
    date: Mapped[datetime.date] = mapped_column(DateTime(timezone=False), nullable=False)
    meal_type: Mapped[str] = mapped_column(String(20), nullable=False)
    name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    items: Mapped[list["MealItem"]] = relationship(
        "MealItem", back_populates="meal", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<Meal date={self.date} type={self.meal_type!r}>"


class MealItem(Base):
    """
    Individual food entry within a meal.

    Macro snapshots are computed at log time:
      snapshot_X = food.X_per_100g * quantity_g / 100

    Historical totals ALWAYS use snapshot columns, never live food macros.
    This ensures historical records remain accurate even if a food entry
    is later corrected.

    food_id is SET NULL (not CASCADE) if food is archived/removed,
    so snapshot values still provide the historical macro data.
    """

    __tablename__ = "meal_item"

    __table_args__ = (
        Index("ix_meal_item_meal_id", "meal_id"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    # CASCADE: meal deleted → all its items are deleted.
    meal_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("meal.id", ondelete="CASCADE"), nullable=False
    )
    # SET NULL: food archived/removed → food_id goes NULL but snapshot macros survive.
    food_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("food.id", ondelete="SET NULL"), nullable=True
    )
    quantity_g: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)

    # ── Macro snapshots (logged at insert time) ───────────────────────────────
    snapshot_calories: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)
    snapshot_protein_g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    snapshot_carbs_g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    snapshot_fat_g: Mapped[Decimal] = mapped_column(Numeric(6, 2), nullable=False)
    snapshot_fiber_g: Mapped[Decimal | None] = mapped_column(Numeric(6, 2), nullable=True)

    logged_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )

    meal: Mapped["Meal"] = relationship("Meal", back_populates="items")
    food: Mapped["Food | None"] = relationship("Food", back_populates="meal_items")

    def __repr__(self) -> str:
        return f"<MealItem meal={self.meal_id} food={self.food_id} qty={self.quantity_g}g>"


class QuickMeal(Base):
    """
    Saved meal template for one-tap logging.
    Example: "Morning Protein Shake" with oats, banana, whey.
    """

    __tablename__ = "quick_meal"

    __table_args__ = (
        CheckConstraint(
            "meal_type IN ('breakfast', 'lunch', 'dinner', 'snack', 'pre_workout', 'post_workout')",
            name="ck_quick_meal_type",
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    meal_type: Mapped[str] = mapped_column(String(20), nullable=False)
    created_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at: Mapped[datetime.datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, server_default=func.now(), onupdate=func.now()
    )

    items: Mapped[list["QuickMealItem"]] = relationship(
        "QuickMealItem", back_populates="quick_meal", cascade="all, delete-orphan"
    )

    def __repr__(self) -> str:
        return f"<QuickMeal name={self.name!r}>"


class QuickMealItem(Base):
    """
    food_id uses RESTRICT: you cannot archive/delete a food that is still
    referenced by an active quick meal template.  Enforce at API layer
    (check quick_meal_item refs before allowing food archive).
    """

    __tablename__ = "quick_meal_item"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quick_meal_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("quick_meal.id", ondelete="CASCADE"), nullable=False
    )
    # RESTRICT: prevent archiving a food still in an active template.
    food_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("food.id", ondelete="RESTRICT"), nullable=False
    )
    quantity_g: Mapped[Decimal] = mapped_column(Numeric(7, 2), nullable=False)

    quick_meal: Mapped["QuickMeal"] = relationship("QuickMeal", back_populates="items")
    food: Mapped["Food"] = relationship("Food", back_populates="quick_meal_items")

    def __repr__(self) -> str:
        return f"<QuickMealItem qm={self.quick_meal_id} food={self.food_id}>"
