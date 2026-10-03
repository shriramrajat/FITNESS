"""
Nutrition router.

Endpoints:
  Food Library      : POST/GET /api/foods, GET/PUT /api/foods/{id}
  Meals             : POST/GET /api/meals, GET/PUT/DELETE /api/meals/{id}
  Meal Items        : POST/GET /api/meals/{id}/items, PUT/DELETE /api/meal-items/{id}
  Daily Nutrition   : GET /api/nutrition/daily
  Quick Meals       : POST/GET /api/quick-meals, GET/PUT/DELETE /api/quick-meals/{id}
  Quick Meal Items  : POST/GET /api/quick-meals/{id}/items, PUT/DELETE /api/quick-meal-items/{id}
  Quick Meal Log    : POST /api/quick-meals/{id}/log
  Weekly Meal Plan  : GET /api/nutrition/weekly-plan
                      PUT /api/nutrition/weekly-plan/options
                      DELETE /api/nutrition/weekly-plan/options/{id}
  Weekly Analytics  : GET /api/nutrition/weekly-analytics
"""
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app.models.nutrition import Food, Meal, MealItem, QuickMeal, QuickMealItem, WeeklyMealPlanOption
from app.models.profile import Profile
from app.schemas.nutrition import (
    DailyNutritionResponse,
    FoodCreate,
    FoodResponse,
    FoodUpdate,
    MealCreate,
    MealItemCreate,
    MealItemResponse,
    MealItemUpdate,
    MealResponse,
    MealTotals,
    MealTypeEnum,
    MealUpdate,
    QuickMealCreate,
    QuickMealItemCreate,
    QuickMealItemResponse,
    QuickMealItemUpdate,
    QuickMealLogRequest,
    QuickMealResponse,
    QuickMealUpdate,
    WeeklyPlanOptionUpsert,
    WeeklyPlanOptionResponse,
    WeeklyPlanResponse,
    WeeklyPlanDaySummary,
    WeeklyPlanDaySlot,
    VALID_SLOTS,
    VALID_OPTIONS,
    SLOT_TO_MEAL_TYPE,
    RecipeMultiplierRequest,
    RecipeMultiplierResponse,
    ScaledItem,
    LogDailyPlanRequest,
    LogDailyPlanResponse,
)
import datetime

router = APIRouter()


# ─────────────────────────────────────────────────────────────────────────────
# Internal helpers
# ─────────────────────────────────────────────────────────────────────────────

def _calc_snapshot(food: Food, quantity_g: Decimal) -> dict:
    """
    Calculate nutrition snapshots for a given quantity using Decimal arithmetic.
    All values are rounded to 2 decimal places matching the DB column precision.
    """
    q = Decimal(str(quantity_g))
    hundredth = Decimal("0.01")
    return {
        "snapshot_calories": (Decimal(str(food.calories_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "snapshot_protein_g": (Decimal(str(food.protein_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "snapshot_carbs_g": (Decimal(str(food.carbs_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "snapshot_fat_g": (Decimal(str(food.fat_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "snapshot_fiber_g": (
            (Decimal(str(food.fiber_per_100g)) * q / Decimal("100")).quantize(hundredth)
            if food.fiber_per_100g is not None
            else None
        ),
    }


def _build_meal_item_response(item: MealItem) -> MealItemResponse:
    """Construct MealItemResponse DTO without ORM mutation."""
    food_name = item.food.name if item.food else None
    return MealItemResponse(
        id=item.id,
        meal_id=item.meal_id,
        food_id=item.food_id,
        food_name=food_name,
        quantity_g=item.quantity_g,
        snapshot_calories=item.snapshot_calories,
        snapshot_protein_g=item.snapshot_protein_g,
        snapshot_carbs_g=item.snapshot_carbs_g,
        snapshot_fat_g=item.snapshot_fat_g,
        snapshot_fiber_g=item.snapshot_fiber_g,
        logged_at=item.logged_at,
    )


def _build_meal_totals(items: list) -> MealTotals:
    """Derive meal nutrition totals from snapshot columns."""
    zero = Decimal("0")
    return MealTotals(
        calories=sum((i.snapshot_calories for i in items), zero),
        protein_g=sum((i.snapshot_protein_g for i in items), zero),
        carbs_g=sum((i.snapshot_carbs_g for i in items), zero),
        fat_g=sum((i.snapshot_fat_g for i in items), zero),
        fiber_g=sum((i.snapshot_fiber_g or zero for i in items), zero),
    )


def _build_meal_response(meal: Meal) -> MealResponse:
    """Construct MealResponse DTO with items and derived totals."""
    item_dtos = [_build_meal_item_response(i) for i in meal.items]
    return MealResponse(
        id=meal.id,
        date=meal.date if isinstance(meal.date, datetime.date) else meal.date.date(),
        meal_type=MealTypeEnum(meal.meal_type),
        name=meal.name,
        logged_at=meal.logged_at,
        items=item_dtos,
        totals=_build_meal_totals(meal.items),
    )


def _calc_qmi_current(item: QuickMealItem) -> dict:
    """Derive current nutrition from live Food definition for quick meal item."""
    food = item.food
    q = Decimal(str(item.quantity_g))
    hundredth = Decimal("0.01")
    return {
        "current_calories": (Decimal(str(food.calories_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "current_protein_g": (Decimal(str(food.protein_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "current_carbs_g": (Decimal(str(food.carbs_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "current_fat_g": (Decimal(str(food.fat_per_100g)) * q / Decimal("100")).quantize(hundredth),
        "current_fiber_g": (
            (Decimal(str(food.fiber_per_100g)) * q / Decimal("100")).quantize(hundredth)
            if food.fiber_per_100g is not None else None
        ),
    }


def _build_qmi_response(item: QuickMealItem) -> QuickMealItemResponse:
    """Construct QuickMealItemResponse DTO."""
    nutrition = _calc_qmi_current(item)
    return QuickMealItemResponse(
        id=item.id,
        quick_meal_id=item.quick_meal_id,
        food_id=item.food_id,
        food_name=item.food.name if item.food else None,
        quantity_g=item.quantity_g,
        **nutrition,
    )


def _build_qm_response(qm: QuickMeal) -> QuickMealResponse:
    """Construct QuickMealResponse DTO with items and derived totals."""
    zero = Decimal("0")
    item_dtos = [_build_qmi_response(i) for i in qm.items]
    totals = MealTotals(
        calories=sum((i.current_calories or zero for i in item_dtos), zero),
        protein_g=sum((i.current_protein_g or zero for i in item_dtos), zero),
        carbs_g=sum((i.current_carbs_g or zero for i in item_dtos), zero),
        fat_g=sum((i.current_fat_g or zero for i in item_dtos), zero),
        fiber_g=sum((i.current_fiber_g or zero for i in item_dtos), zero),
    )
    return QuickMealResponse(
        id=qm.id,
        name=qm.name,
        meal_type=MealTypeEnum(qm.meal_type),
        created_at=qm.created_at,
        updated_at=qm.updated_at,
        items=item_dtos,
        totals=totals,
    )


# ─────────────────────────────────────────────────────────────────────────────
# FOOD endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/foods", response_model=FoodResponse, status_code=status.HTTP_201_CREATED)
def create_food(payload: FoodCreate, db: Session = Depends(get_db)):
    food = Food(**payload.model_dump())
    db.add(food)
    db.commit()
    db.refresh(food)
    return food


@router.get("/foods", response_model=List[FoodResponse])
def list_foods(
    search: Optional[str] = Query(None, description="Case-insensitive partial name search"),
    db: Session = Depends(get_db),
):
    stmt = select(Food).where(Food.is_archived == False)  # noqa: E712
    if search:
        term = search.strip()
        if term:
            stmt = stmt.where(Food.name.ilike(f"%{term}%"))
    stmt = stmt.order_by(Food.name)
    return db.execute(stmt).scalars().all()


@router.get("/foods/{food_id}", response_model=FoodResponse)
def get_food(food_id: int, db: Session = Depends(get_db)):
    food = db.get(Food, food_id)
    if not food or food.is_archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
    return food


@router.put("/foods/{food_id}", response_model=FoodResponse)
def update_food(food_id: int, payload: FoodUpdate, db: Session = Depends(get_db)):
    food = db.get(Food, food_id)
    if not food:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")

    updates = payload.model_dump(exclude_unset=True)

    # If archiving, check for active quick_meal_item references (RESTRICT FK)
    if updates.get("is_archived") is True and not food.is_archived:
        qmi_count = db.execute(
            select(func.count(QuickMealItem.id)).where(QuickMealItem.food_id == food_id)
        ).scalar()
        if qmi_count and qmi_count > 0:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Cannot archive food: it is referenced by {qmi_count} quick meal template(s). "
                "Remove those quick meal items first.",
            )

    for key, value in updates.items():
        setattr(food, key, value)

    db.commit()
    db.refresh(food)
    return food


@router.delete("/foods/{food_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_food(food_id: int, db: Session = Depends(get_db)):
    food = db.get(Food, food_id)
    if not food or food.is_archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")

    qmi_count = db.execute(
        select(func.count(QuickMealItem.id)).where(QuickMealItem.food_id == food_id)
    ).scalar()
    if qmi_count and qmi_count > 0:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Cannot delete food: it is referenced by {qmi_count} quick meal template(s). "
            "Remove it from templates first.",
        )

    # Archive food to preserve historical meal_item snapshots
    food.is_archived = True
    db.commit()
    return None


# ─────────────────────────────────────────────────────────────────────────────
# MEAL endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/meals", response_model=MealResponse, status_code=status.HTTP_201_CREATED)
def create_meal(payload: MealCreate, db: Session = Depends(get_db)):
    meal = Meal(
        date=payload.date,
        meal_type=payload.meal_type.value,
        name=payload.name,
    )
    db.add(meal)
    db.commit()
    # Re-fetch with items eagerly loaded
    meal = db.execute(
        select(Meal).where(Meal.id == meal.id)
        .options(selectinload(Meal.items).joinedload(MealItem.food))
    ).scalar_one()
    return _build_meal_response(meal)


@router.get("/meals", response_model=List[MealResponse])
def list_meals(
    date: Optional[datetime.date] = Query(None, description="Filter by local date"),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Meal)
        .options(selectinload(Meal.items).joinedload(MealItem.food))
        .order_by(Meal.date.desc(), Meal.logged_at.desc())
    )
    if date is not None:
        stmt = stmt.where(Meal.date == date)
    meals = db.execute(stmt).scalars().all()
    return [_build_meal_response(m) for m in meals]


@router.get("/meals/{meal_id}", response_model=MealResponse)
def get_meal(meal_id: int, db: Session = Depends(get_db)):
    meal = db.execute(
        select(Meal).where(Meal.id == meal_id)
        .options(selectinload(Meal.items).joinedload(MealItem.food))
    ).scalar_one_or_none()
    if not meal:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal not found")
    return _build_meal_response(meal)


@router.put("/meals/{meal_id}", response_model=MealResponse)
def update_meal(meal_id: int, payload: MealUpdate, db: Session = Depends(get_db)):
    meal = db.get(Meal, meal_id)
    if not meal:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal not found")

    updates = payload.model_dump(exclude_unset=True)
    if "meal_type" in updates and updates["meal_type"] is not None:
        updates["meal_type"] = updates["meal_type"].value
    for key, value in updates.items():
        setattr(meal, key, value)

    db.commit()

    meal = db.execute(
        select(Meal).where(Meal.id == meal_id)
        .options(selectinload(Meal.items).joinedload(MealItem.food))
    ).scalar_one()
    return _build_meal_response(meal)


@router.delete("/meals/{meal_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal(meal_id: int, db: Session = Depends(get_db)):
    meal = db.get(Meal, meal_id)
    if not meal:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal not found")
    db.delete(meal)
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# MEAL ITEM endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.post(
    "/meals/{meal_id}/items",
    response_model=MealItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_meal_item(meal_id: int, payload: MealItemCreate, db: Session = Depends(get_db)):
    meal = db.get(Meal, meal_id)
    if not meal:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal not found")

    if payload.food_id is not None:
        food = db.get(Food, payload.food_id)
        if not food:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
        if food.is_archived:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot log an archived food")

        snapshots = _calc_snapshot(food, payload.quantity_g)
        item = MealItem(
            meal_id=meal_id,
            food_id=food.id,
            quantity_g=payload.quantity_g,
            **snapshots,
        )
    else:
        hundredth = Decimal("0.01")
        item = MealItem(
            meal_id=meal_id,
            food_id=None,
            quantity_g=payload.quantity_g or Decimal("1.0"),
            snapshot_calories=Decimal(str(payload.calories)).quantize(hundredth),
            snapshot_protein_g=Decimal(str(payload.protein_g)).quantize(hundredth),
            snapshot_carbs_g=Decimal(str(payload.carbs_g)).quantize(hundredth),
            snapshot_fat_g=Decimal(str(payload.fat_g)).quantize(hundredth),
            snapshot_fiber_g=Decimal(str(payload.fiber_g)).quantize(hundredth) if payload.fiber_g is not None else None,
        )

    db.add(item)
    db.commit()

    # Re-fetch with food joined for response
    item = db.execute(
        select(MealItem).where(MealItem.id == item.id).options(joinedload(MealItem.food))
    ).scalar_one()
    return _build_meal_item_response(item)


@router.get("/meals/{meal_id}/items", response_model=List[MealItemResponse])
def get_meal_items(meal_id: int, db: Session = Depends(get_db)):
    meal = db.get(Meal, meal_id)
    if not meal:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal not found")

    items = db.execute(
        select(MealItem)
        .where(MealItem.meal_id == meal_id)
        .options(joinedload(MealItem.food))
        .order_by(MealItem.logged_at)
    ).scalars().all()
    return [_build_meal_item_response(i) for i in items]


@router.put("/meal-items/{item_id}", response_model=MealItemResponse)
def update_meal_item(item_id: int, payload: MealItemUpdate, db: Session = Depends(get_db)):
    item = db.execute(
        select(MealItem).where(MealItem.id == item_id).options(joinedload(MealItem.food))
    ).scalar_one_or_none()
    if not item:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal item not found")

    hundredth = Decimal("0.01")
    old_qty = item.quantity_g if item.quantity_g > Decimal("0") else Decimal("1.0")
    new_qty = payload.quantity_g

    if item.food and not item.food.is_archived:
        snapshots = _calc_snapshot(item.food, new_qty)
        for key, value in snapshots.items():
            setattr(item, key, value)
    else:
        # Scale stored historical snapshots proportionally to preserve macro ratios
        ratio = Decimal(str(new_qty)) / Decimal(str(old_qty))
        item.snapshot_calories = (item.snapshot_calories * ratio).quantize(hundredth)
        item.snapshot_protein_g = (item.snapshot_protein_g * ratio).quantize(hundredth)
        item.snapshot_carbs_g = (item.snapshot_carbs_g * ratio).quantize(hundredth)
        item.snapshot_fat_g = (item.snapshot_fat_g * ratio).quantize(hundredth)
        if item.snapshot_fiber_g is not None:
            item.snapshot_fiber_g = (item.snapshot_fiber_g * ratio).quantize(hundredth)

    item.quantity_g = new_qty
    db.commit()

    item = db.execute(
        select(MealItem).where(MealItem.id == item.id).options(joinedload(MealItem.food))
    ).scalar_one()
    return _build_meal_item_response(item)


@router.delete("/meal-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_meal_item(item_id: int, db: Session = Depends(get_db)):
    item = db.get(MealItem, item_id)
    if not item:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Meal item not found")
    db.delete(item)
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# DAILY NUTRITION endpoint
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/nutrition/daily", response_model=DailyNutritionResponse)
def get_daily_nutrition(
    date: datetime.date = Query(..., description="Local calendar date (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    # Aggregate snapshot totals for all meal items on this date
    rows = db.execute(
        select(MealItem)
        .join(Meal, MealItem.meal_id == Meal.id)
        .where(Meal.date == date)
    ).scalars().all()

    zero = Decimal("0")
    calories = sum((r.snapshot_calories for r in rows), zero)
    protein = sum((r.snapshot_protein_g for r in rows), zero)
    carbs = sum((r.snapshot_carbs_g for r in rows), zero)
    fat = sum((r.snapshot_fat_g for r in rows), zero)
    fiber = sum((r.snapshot_fiber_g or zero for r in rows), zero)

    # Count distinct meals on this date
    meal_count = db.execute(
        select(func.count(Meal.id)).where(Meal.date == date)
    ).scalar() or 0

    # Fetch profile targets (profile is optional)
    profile = db.get(Profile, 1)
    cal_target = profile.daily_calorie_target if profile else None
    prot_target = profile.daily_protein_target_g if profile else None

    remaining_cal = (Decimal(cal_target) - calories) if cal_target is not None else None
    remaining_prot = (Decimal(prot_target) - protein) if prot_target is not None else None

    return DailyNutritionResponse(
        date=date,
        meal_count=meal_count,
        calories=calories,
        protein_g=protein,
        carbs_g=carbs,
        fat_g=fat,
        fiber_g=fiber,
        calorie_target=cal_target,
        protein_target_g=prot_target,
        remaining_calories=remaining_cal,
        remaining_protein_g=remaining_prot,
    )


# ─────────────────────────────────────────────────────────────────────────────
# QUICK MEAL endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/quick-meals", response_model=QuickMealResponse, status_code=status.HTTP_201_CREATED)
def create_quick_meal(payload: QuickMealCreate, db: Session = Depends(get_db)):
    qm = QuickMeal(name=payload.name, meal_type=payload.meal_type.value)
    db.add(qm)
    db.commit()
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == qm.id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one()
    return _build_qm_response(qm)


@router.get("/quick-meals", response_model=List[QuickMealResponse])
def list_quick_meals(db: Session = Depends(get_db)):
    qms = db.execute(
        select(QuickMeal)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
        .order_by(QuickMeal.name)
    ).scalars().all()
    return [_build_qm_response(qm) for qm in qms]


@router.get("/quick-meals/{qm_id}", response_model=QuickMealResponse)
def get_quick_meal(qm_id: int, db: Session = Depends(get_db)):
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == qm_id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one_or_none()
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")
    return _build_qm_response(qm)


@router.put("/quick-meals/{qm_id}", response_model=QuickMealResponse)
def update_quick_meal(qm_id: int, payload: QuickMealUpdate, db: Session = Depends(get_db)):
    qm = db.get(QuickMeal, qm_id)
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")

    updates = payload.model_dump(exclude_unset=True)
    if "meal_type" in updates and updates["meal_type"] is not None:
        updates["meal_type"] = updates["meal_type"].value
    for key, value in updates.items():
        setattr(qm, key, value)

    db.commit()
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == qm_id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one()
    return _build_qm_response(qm)


@router.delete("/quick-meals/{qm_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quick_meal(qm_id: int, db: Session = Depends(get_db)):
    qm = db.get(QuickMeal, qm_id)
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")
    db.delete(qm)
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# QUICK MEAL ITEM endpoints
# ─────────────────────────────────────────────────────────────────────────────

@router.post(
    "/quick-meals/{qm_id}/items",
    response_model=QuickMealItemResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_quick_meal_item(qm_id: int, payload: QuickMealItemCreate, db: Session = Depends(get_db)):
    qm = db.get(QuickMeal, qm_id)
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")

    food = db.get(Food, payload.food_id)
    if not food:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Food not found")
    if food.is_archived:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Cannot add an archived food to a quick meal")

    qmi = QuickMealItem(quick_meal_id=qm_id, food_id=food.id, quantity_g=payload.quantity_g)
    db.add(qmi)
    db.commit()

    qmi = db.execute(
        select(QuickMealItem).where(QuickMealItem.id == qmi.id).options(joinedload(QuickMealItem.food))
    ).scalar_one()
    return _build_qmi_response(qmi)


@router.get("/quick-meals/{qm_id}/items", response_model=List[QuickMealItemResponse])
def get_quick_meal_items(qm_id: int, db: Session = Depends(get_db)):
    qm = db.get(QuickMeal, qm_id)
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")

    items = db.execute(
        select(QuickMealItem)
        .where(QuickMealItem.quick_meal_id == qm_id)
        .options(joinedload(QuickMealItem.food))
    ).scalars().all()
    return [_build_qmi_response(i) for i in items]


@router.put("/quick-meal-items/{item_id}", response_model=QuickMealItemResponse)
def update_quick_meal_item(item_id: int, payload: QuickMealItemUpdate, db: Session = Depends(get_db)):
    qmi = db.execute(
        select(QuickMealItem).where(QuickMealItem.id == item_id).options(joinedload(QuickMealItem.food))
    ).scalar_one_or_none()
    if not qmi:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal item not found")

    qmi.quantity_g = payload.quantity_g
    db.commit()

    qmi = db.execute(
        select(QuickMealItem).where(QuickMealItem.id == qmi.id).options(joinedload(QuickMealItem.food))
    ).scalar_one()
    return _build_qmi_response(qmi)


@router.delete("/quick-meal-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_quick_meal_item(item_id: int, db: Session = Depends(get_db)):
    qmi = db.get(QuickMealItem, item_id)
    if not qmi:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal item not found")
    db.delete(qmi)
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# QUICK MEAL LOG endpoint
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/quick-meals/{qm_id}/log", response_model=MealResponse, status_code=status.HTTP_201_CREATED)
def log_quick_meal(qm_id: int, payload: QuickMealLogRequest, db: Session = Depends(get_db)):
    """
    Log a quick meal template as a real Meal with MealItem records.

    Transaction: read template -> create Meal -> create all MealItems with
    nutrition snapshots from CURRENT food definitions -> commit atomically.
    If any item's food has been archived (or removed), the entire operation fails.
    """
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == qm_id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one_or_none()
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")
    if not qm.items:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Quick meal has no items — add items before logging")

    # Validate all foods are available BEFORE creating any records
    for qmi in qm.items:
        if not qmi.food or qmi.food.is_archived:
            name = qmi.food.name if qmi.food else f"food_id={qmi.food_id}"
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Food '{name}' is archived. Update the quick meal template before logging.",
            )

    # Create the Meal record
    meal = Meal(
        date=payload.date,
        meal_type=qm.meal_type,
        name=payload.name or qm.name,
    )
    db.add(meal)
    db.flush()  # assign meal.id without committing

    # Create MealItem records with nutrition snapshots from CURRENT food definitions
    for qmi in qm.items:
        snapshots = _calc_snapshot(qmi.food, qmi.quantity_g)
        item = MealItem(
            meal_id=meal.id,
            food_id=qmi.food_id,
            quantity_g=qmi.quantity_g,
            **snapshots,
        )
        db.add(item)

    db.commit()  # single atomic commit: meal + all items

    # Re-fetch fully for response
    meal = db.execute(
        select(Meal).where(Meal.id == meal.id)
        .options(selectinload(Meal.items).joinedload(MealItem.food))
    ).scalar_one()
    return _build_meal_response(meal)


# ─────────────────────────────────────────────────────────────────────────────
# WEEKLY MEAL PLAN endpoints
# ─────────────────────────────────────────────────────────────────────────────

_WEEKDAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def _build_weekly_option_response(opt: WeeklyMealPlanOption) -> WeeklyPlanOptionResponse:
    """Construct WeeklyPlanOptionResponse DTO."""
    return WeeklyPlanOptionResponse(
        id=opt.id,
        weekday=opt.weekday,
        slot_key=opt.slot_key,
        option_key=opt.option_key,
        quick_meal_id=opt.quick_meal_id,
        quick_meal=_build_qm_response(opt.quick_meal) if opt.quick_meal else None,
        created_at=opt.created_at,
        updated_at=opt.updated_at,
    )


@router.get("/nutrition/weekly-plan", response_model=WeeklyPlanResponse)
def get_weekly_plan(db: Session = Depends(get_db)):
    """
    Return the complete 7-day meal plan schedule.
    Each day has 3 slots (main_meal_1, short_meal, dinner),
    each slot has up to 3 options (A, B, C).
    Slots/options with no assignment are returned as null.
    """
    opts = db.execute(
        select(WeeklyMealPlanOption)
        .options(
            joinedload(WeeklyMealPlanOption.quick_meal)
            .selectinload(QuickMeal.items)
            .joinedload(QuickMealItem.food)
        )
        .order_by(WeeklyMealPlanOption.weekday, WeeklyMealPlanOption.slot_key, WeeklyMealPlanOption.option_key)
    ).scalars().all()

    # Index by (weekday, slot_key, option_key)
    opt_map: dict = {
        (o.weekday, o.slot_key, o.option_key): o for o in opts
    }

    days = []
    for day in range(7):
        slots = []
        for slot in ["main_meal_1", "short_meal", "dinner"]:
            options_dict = {}
            for option in ["A", "B", "C"]:
                opt = opt_map.get((day, slot, option))
                options_dict[option] = _build_weekly_option_response(opt) if opt else None
            slots.append(WeeklyPlanDaySlot(
                slot_key=slot,
                meal_type=SLOT_TO_MEAL_TYPE[slot],
                options=options_dict,
            ))
        days.append(WeeklyPlanDaySummary(
            weekday=day,
            weekday_name=_WEEKDAY_NAMES[day],
            slots=slots,
        ))

    return WeeklyPlanResponse(days=days)


@router.post("/nutrition/weekly-plan", response_model=WeeklyPlanOptionResponse)
@router.put("/nutrition/weekly-plan/options", response_model=WeeklyPlanOptionResponse)
def upsert_weekly_plan_option(payload: WeeklyPlanOptionUpsert, db: Session = Depends(get_db)):
    """
    Create or update a single weekday/slot/option assignment.
    If the weekday+slot+option combination already exists, update the quick_meal_id.
    """
    if payload.slot_key not in VALID_SLOTS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            f"slot_key must be one of {sorted(VALID_SLOTS)}")
    if payload.option_key not in VALID_OPTIONS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY,
                            f"option_key must be one of {sorted(VALID_OPTIONS)}")

    # Validate the referenced quick meal exists
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == payload.quick_meal_id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one_or_none()
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")

    # Upsert: check if assignment already exists
    existing = db.execute(
        select(WeeklyMealPlanOption).where(
            WeeklyMealPlanOption.weekday == payload.weekday,
            WeeklyMealPlanOption.slot_key == payload.slot_key,
            WeeklyMealPlanOption.option_key == payload.option_key,
        )
    ).scalar_one_or_none()

    if existing:
        existing.quick_meal_id = payload.quick_meal_id
        db.commit()
        opt = existing
    else:
        opt = WeeklyMealPlanOption(
            weekday=payload.weekday,
            slot_key=payload.slot_key,
            option_key=payload.option_key,
            quick_meal_id=payload.quick_meal_id,
        )
        db.add(opt)
        db.commit()

    # Re-fetch with quick_meal eagerly loaded
    opt = db.execute(
        select(WeeklyMealPlanOption).where(WeeklyMealPlanOption.id == opt.id)
        .options(
            joinedload(WeeklyMealPlanOption.quick_meal)
            .selectinload(QuickMeal.items)
            .joinedload(QuickMealItem.food)
        )
    ).scalar_one()
    return _build_weekly_option_response(opt)


@router.delete("/nutrition/weekly-plan/options/{option_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_weekly_plan_option(option_id: int, db: Session = Depends(get_db)):
    """
    Remove a weekday/slot/option assignment without deleting the quick meal.
    The quick meal template itself is NOT deleted.
    """
    opt = db.get(WeeklyMealPlanOption, option_id)
    if not opt:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Weekly plan option not found")
    db.delete(opt)
    db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# WEEKLY ANALYTICS endpoint
# ─────────────────────────────────────────────────────────────────────────────

@router.get("/nutrition/weekly-analytics")
def get_weekly_analytics(
    start_date: datetime.date = Query(..., description="Start of period (YYYY-MM-DD)"),
    end_date: datetime.date = Query(..., description="End of period (YYYY-MM-DD)"),
    db: Session = Depends(get_db),
):
    """
    Weekly nutrition summary for a date range.
    Returns per-day calorie/protein totals, days with data, and target adherence.
    Distinguishes missing data from zero consumption.
    """
    if end_date < start_date:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "end_date must be >= start_date")

    # Fetch profile targets
    profile = db.get(Profile, 1)
    cal_target = profile.daily_calorie_target if profile else None
    prot_target = profile.daily_protein_target_g if profile else None

    zero = Decimal("0")

    # Aggregate per day
    rows = db.execute(
        select(
            Meal.date,
            func.sum(MealItem.snapshot_calories).label("calories"),
            func.sum(MealItem.snapshot_protein_g).label("protein_g"),
            func.sum(MealItem.snapshot_carbs_g).label("carbs_g"),
            func.sum(MealItem.snapshot_fat_g).label("fat_g"),
        )
        .join(MealItem, MealItem.meal_id == Meal.id)
        .where(Meal.date >= start_date)
        .where(Meal.date <= end_date)
        .group_by(Meal.date)
        .order_by(Meal.date)
    ).all()

    # Build per-day data
    day_data = {}
    for row in rows:
        date_key = row.date if isinstance(row.date, datetime.date) else row.date.date()
        cals = float(row.calories or zero)
        prot = float(row.protein_g or zero)
        day_data[str(date_key)] = {
            "date": str(date_key),
            "calories": cals,
            "protein_g": prot,
            "carbs_g": float(row.carbs_g or zero),
            "fat_g": float(row.fat_g or zero),
            "has_data": True,
            "meets_calorie_target": (cals >= cal_target) if cal_target else None,
            "meets_protein_target": (prot >= prot_target) if prot_target else None,
        }

    days_with_data = len(day_data)
    if days_with_data > 0:
        all_cals = [d["calories"] for d in day_data.values()]
        all_prot = [d["protein_g"] for d in day_data.values()]
        avg_calories = round(sum(all_cals) / days_with_data, 1)
        avg_protein = round(sum(all_prot) / days_with_data, 1)
        days_meeting_cal = sum(1 for d in day_data.values() if d["meets_calorie_target"]) if cal_target else None
        days_meeting_prot = sum(1 for d in day_data.values() if d["meets_protein_target"]) if prot_target else None
    else:
        avg_calories = None
        avg_protein = None
        days_meeting_cal = None
        days_meeting_prot = None

    return {
        "start_date": str(start_date),
        "end_date": str(end_date),
        "calorie_target": cal_target,
        "protein_target_g": prot_target,
        "days_with_data": days_with_data,
        "avg_calories": avg_calories,
        "avg_protein_g": avg_protein,
        "days_meeting_calorie_target": days_meeting_cal,
        "days_meeting_protein_target": days_meeting_prot,
        "daily_breakdown": list(day_data.values()),
    }


# ─────────────────────────────────────────────────────────────────────────────
# RECIPE MULTIPLIER & FAST DAILY PLAN LOGGER
# ─────────────────────────────────────────────────────────────────────────────

@router.post("/nutrition/recipe-multiplier", response_model=RecipeMultiplierResponse)
def calculate_recipe_multiplier(payload: RecipeMultiplierRequest, db: Session = Depends(get_db)):
    """
    Scale a saved QuickMeal template by a multiplier (e.g. 1.5x) and calculate
    per-serving totals for meal prep batch scaling.
    """
    qm = db.execute(
        select(QuickMeal).where(QuickMeal.id == payload.quick_meal_id)
        .options(selectinload(QuickMeal.items).joinedload(QuickMealItem.food))
    ).scalar_one_or_none()
    if not qm:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Quick meal not found")

    mult = Decimal(str(payload.multiplier))
    servings = Decimal(str(payload.target_servings))

    scaled_items = []
    tot_cal = Decimal("0")
    tot_prot = Decimal("0")
    tot_carb = Decimal("0")
    tot_fat = Decimal("0")
    tot_fib = Decimal("0")

    for item in qm.items:
        if not item.food or item.food.is_archived:
            continue
        orig_q = item.quantity_g
        scaled_q = round(orig_q * mult, 2)
        snaps = _calc_snapshot(item.food, scaled_q)

        tot_cal += snaps["snapshot_calories"]
        tot_prot += snaps["snapshot_protein_g"]
        tot_carb += snaps["snapshot_carbs_g"]
        tot_fat += snaps["snapshot_fat_g"]
        tot_fib += snaps["snapshot_fiber_g"] or Decimal("0")

        scaled_items.append(ScaledItem(
            food_id=item.food_id,
            food_name=item.food.name,
            original_quantity_g=orig_q,
            scaled_quantity_g=scaled_q,
            scaled_calories=snaps["snapshot_calories"],
            scaled_protein_g=snaps["snapshot_protein_g"],
            scaled_carbs_g=snaps["snapshot_carbs_g"],
            scaled_fat_g=snaps["snapshot_fat_g"],
            scaled_fiber_g=snaps["snapshot_fiber_g"] or Decimal("0"),
        ))

    scaled_totals = MealTotals(
        calories=tot_cal,
        protein_g=tot_prot,
        carbs_g=tot_carb,
        fat_g=tot_fat,
        fiber_g=tot_fib,
    )

    per_serving = MealTotals(
        calories=round(tot_cal / servings, 2),
        protein_g=round(tot_prot / servings, 2),
        carbs_g=round(tot_carb / servings, 2),
        fat_g=round(tot_fat / servings, 2),
        fiber_g=round(tot_fib / servings, 2),
    )

    return RecipeMultiplierResponse(
        quick_meal_id=qm.id,
        quick_meal_name=qm.name,
        multiplier=payload.multiplier,
        target_servings=payload.target_servings,
        scaled_items=scaled_items,
        scaled_totals=scaled_totals,
        per_serving_totals=per_serving,
    )


@router.post("/nutrition/log-daily-plan", response_model=LogDailyPlanResponse)
def log_daily_plan(payload: LogDailyPlanRequest, db: Session = Depends(get_db)):
    """
    Log all selected meal plan options for a given date into real logged Meals & MealItems.
    """
    target_date = payload.date
    weekday = target_date.weekday()  # Mon=0 ... Sun=6

    logged_meals = []

    for slot_key, option_key in payload.selections.items():
        if slot_key not in VALID_SLOTS or option_key not in VALID_OPTIONS:
            continue

        # Look up option assignment for this weekday
        opt = db.execute(
            select(WeeklyMealPlanOption).where(
                WeeklyMealPlanOption.weekday == weekday,
                WeeklyMealPlanOption.slot_key == slot_key,
                WeeklyMealPlanOption.option_key == option_key,
            )
            .options(
                joinedload(WeeklyMealPlanOption.quick_meal)
                .selectinload(QuickMeal.items)
                .joinedload(QuickMealItem.food)
            )
        ).scalar_one_or_none()

        if not opt or not opt.quick_meal or not opt.quick_meal.items:
            continue

        qm = opt.quick_meal
        meal_type = SLOT_TO_MEAL_TYPE.get(slot_key, qm.meal_type)

        # Idempotency check: Remove pre-existing logged plan meal for same date, slot/type, and template name
        existing_meals = db.execute(
            select(Meal).where(
                Meal.date == target_date,
                Meal.meal_type == meal_type,
                Meal.name == qm.name,
            )
        ).scalars().all()
        for em in existing_meals:
            db.delete(em)
        if existing_meals:
            db.flush()

        # Create Meal
        meal = Meal(
            date=target_date,
            meal_type=meal_type,
            name=qm.name,
        )
        db.add(meal)
        db.flush()

        # Create MealItems
        for qmi in qm.items:
            if not qmi.food or qmi.food.is_archived:
                continue
            snaps = _calc_snapshot(qmi.food, qmi.quantity_g)
            item = MealItem(
                meal_id=meal.id,
                food_id=qmi.food_id,
                quantity_g=qmi.quantity_g,
                **snaps,
            )
            db.add(item)

        db.commit()

        # Fetch created meal
        full_meal = db.execute(
            select(Meal).where(Meal.id == meal.id)
            .options(selectinload(Meal.items).joinedload(MealItem.food))
        ).scalar_one()

        logged_meals.append(_build_meal_response(full_meal))

    return LogDailyPlanResponse(
        date=target_date,
        logged_meals_count=len(logged_meals),
        logged_meals=logged_meals,
    )


