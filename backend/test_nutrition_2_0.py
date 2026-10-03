"""
Nutrition 2.0 Comprehensive Test Suite
Tests all new Nutrition 2.0 endpoints:
1. Food Library Search (/api/foods?search=...)
2. Recipe Multiplier (/api/nutrition/recipe-multiplier)
3. Weekly Plan matrix (/api/nutrition/weekly-plan GET & POST)
4. Fast Daily Plan Logger (/api/nutrition/log-daily-plan)
5. Weekly Compliance Analytics (/api/nutrition/weekly-analytics)
"""
import sys
import datetime
from decimal import Decimal
from fastapi.testclient import TestClient

from app.main import app
from app.database import SessionLocal
from app.models.nutrition import Food, QuickMeal, QuickMealItem, WeeklyMealPlanOption, Meal

client = TestClient(app)

PASS = 0
FAIL = 0
FAILURES = []

def check(name: str, condition: bool, detail: str = ""):
    global PASS, FAIL
    if condition:
        PASS += 1
        print(f"  PASS  {name}")
    else:
        FAIL += 1
        msg = f"  FAIL  {name}" + (f" :: {detail}" if detail else "")
        print(msg)
        FAILURES.append(msg)

def run_tests():
    print("=== NUTRITION 2.0 API TEST SUITE ===")

    # 1. Food Library Search
    res = client.get("/api/foods?search=paneer")
    check("1. Food Search returns 200", res.status_code == 200, f"Status: {res.status_code}")
    data = res.json()
    check("2. Food Search returns list", isinstance(data, list))

    # 2. Recipe Multiplier
    with SessionLocal() as db:
        qm = db.query(QuickMeal).first()
        if not qm:
            qm = QuickMeal(name="Test QM", meal_type="lunch")
            db.add(qm)
            db.commit()
            db.refresh(qm)
        qm_id = qm.id

    res = client.post("/api/nutrition/recipe-multiplier", json={
        "quick_meal_id": qm_id,
        "multiplier": 1.5,
        "target_servings": 3
    })
    check("3. Recipe Multiplier returns 200", res.status_code == 200, f"Status: {res.status_code}")
    if res.status_code == 200:
        mult_data = res.json()
        check("4. Recipe Multiplier returns scaled totals", "scaled_totals" in mult_data)
        check("5. Recipe Multiplier returns per_serving_totals", "per_serving_totals" in mult_data)

    # 3. Weekly Meal Plan GET
    res = client.get("/api/nutrition/weekly-plan")
    check("6. Weekly Plan GET returns 200", res.status_code == 200, f"Status: {res.status_code}")
    if res.status_code == 200:
        wp_data = res.json()
        check("7. Weekly Plan has 7 days", len(wp_data.get("days", [])) == 7)
        first_day = wp_data["days"][0]
        check("8. Day summary has weekday and slots", "weekday" in first_day and "slots" in first_day)
        check("9. Day has 3 meal slots", len(first_day["slots"]) == 3)

    # 4. Weekly Meal Plan POST (Assign option)
    res = client.post("/api/nutrition/weekly-plan", json={
        "weekday": 0,
        "slot_key": "main_meal_1",
        "option_key": "A",
        "quick_meal_id": qm_id
    })
    check("10. Assign Weekly Plan Option returns 200", res.status_code == 200, f"Status: {res.status_code}")
    if res.status_code == 200:
        opt_data = res.json()
        check("11. Assigned Option has quick_meal_id", opt_data.get("quick_meal_id") == qm_id)

    # 5. Fast Daily Plan Logger
    today = datetime.date.today()
    today_str = today.isoformat()
    res = client.post("/api/nutrition/log-daily-plan", json={
        "date": today_str,
        "selections": {
            "main_meal_1": "A"
        }
    })
    check("12. Fast Log Daily Plan returns 200", res.status_code == 200, f"Status: {res.status_code}")
    if res.status_code == 200:
        log_data = res.json()
        check("13. Fast Log Daily Plan response includes logged_meals", "logged_meals" in log_data)

    # 6. Compliance & Analytics GET
    start_str = (today - datetime.timedelta(days=6)).isoformat()
    res = client.get(f"/api/nutrition/weekly-analytics?start_date={start_str}&end_date={today_str}")
    check("14. Weekly Analytics GET returns 200", res.status_code == 200, f"Status: {res.status_code}")
    if res.status_code == 200:
        an_data = res.json()
        check("15. Analytics response includes daily_breakdown", "daily_breakdown" in an_data)
        check("16. Breakdown has start_date and end_date", "start_date" in an_data and "end_date" in an_data)

    # Cleanup test data created during run
    with SessionLocal() as db:
        db.query(WeeklyMealPlanOption).filter(WeeklyMealPlanOption.quick_meal_id == qm_id).delete()
        db.query(QuickMealItem).filter(QuickMealItem.quick_meal_id == qm_id).delete()
        db.query(QuickMeal).filter(QuickMeal.id == qm_id).delete()
        db.commit()

    print(f"\nRESULTS: {PASS} PASS | {FAIL} FAIL")
    if FAIL > 0:
        print("FAILURES:")
        for f in FAILURES:
            print(f)
        sys.exit(1)
    else:
        print("ALL NUTRITION 2.0 TESTS PASSED SUCCESSFULLY!")

if __name__ == "__main__":
    run_tests()
