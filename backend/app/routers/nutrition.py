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
"""
from decimal import Decimal
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.database import get_db
from app.models.nutrition import Food, Meal, MealItem, QuickMeal, QuickMealItem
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

    food = item.food
    if not food:
        # food_id was SET NULL — cannot recalculate without food definition
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "The original food for this item has been removed. Delete and re-add the item.",
        )

    # Recalculate snapshot from CURRENT food definition at new quantity
    snapshots = _calc_snapshot(food, payload.quantity_g)
    item.quantity_g = payload.quantity_g
    for key, value in snapshots.items():
        setattr(item, key, value)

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
