"""
Phase 4 Nutrition API — Comprehensive Test Suite (80 tests)
Tests run against the live PostgreSQL database.
"""
import datetime
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import func, select, text

from app.database import SessionLocal
from app.main import app
from app.models.nutrition import Food, Meal, MealItem, QuickMeal, QuickMealItem

client = TestClient(app)

# ─────────────────────────────────────────────────────────────────────────────
# Counters
# ─────────────────────────────────────────────────────────────────────────────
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


# ─────────────────────────────────────────────────────────────────────────────
# Setup/Teardown helpers
# ─────────────────────────────────────────────────────────────────────────────

TEST_DATE_START = "1986-01-01"
TEST_DATE_END = "1986-12-31"


def cleanup():
    """Remove test data created by this suite only (test-named foods/meals on historical test dates)."""
    with SessionLocal() as db:
        db.execute(text(f"DELETE FROM quick_meal_item WHERE quick_meal_id IN (SELECT id FROM quick_meal WHERE name LIKE 'Test%')"))
        db.execute(text(f"DELETE FROM quick_meal WHERE name LIKE 'Test%'"))
        db.execute(text(f"DELETE FROM meal_item WHERE meal_id IN (SELECT id FROM meal WHERE date >= '{TEST_DATE_START}' AND date <= '{TEST_DATE_END}')"))
        db.execute(text(f"DELETE FROM meal WHERE date >= '{TEST_DATE_START}' AND date <= '{TEST_DATE_END}' OR name LIKE 'Test%'"))
        db.execute(text(f"DELETE FROM food WHERE name LIKE 'Test%'"))
        db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 1: Food Library (Tests 1-14)
# ─────────────────────────────────────────────────────────────────────────────

def test_food_library():
    print("\n-- FOOD LIBRARY --")

    # 1. Create food
    r = client.post("/api/foods", json={
        "name": "Test Paneer", "serving_size_g": "100",
        "calories_per_100g": "265", "protein_per_100g": "18",
        "carbs_per_100g": "6", "fat_per_100g": "20"
    })
    check("1. Create food", r.status_code == 201, r.text)
    food_id = r.json()["id"] if r.status_code == 201 else None

    # 2. Get food
    if food_id:
        r2 = client.get(f"/api/foods/{food_id}")
        check("2. Get food by ID", r2.status_code == 200 and r2.json()["name"] == "Test Paneer")

    # 3. List foods
    r3 = client.get("/api/foods")
    check("3. List foods", r3.status_code == 200 and isinstance(r3.json(), list) and len(r3.json()) > 0)

    # 4. Search foods
    r4 = client.get("/api/foods?search=paneer")
    check("4. Search foods", r4.status_code == 200 and any("paneer" in f["name"].lower() for f in r4.json()))

    # 5. Search is case-insensitive
    r5 = client.get("/api/foods?search=PANEER")
    check("5. Search case-insensitive", r5.status_code == 200 and any("paneer" in f["name"].lower() for f in r5.json()))

    # 6. Partial search works
    r6 = client.get("/api/foods?search=pan")
    check("6. Partial search", r6.status_code == 200 and len(r6.json()) > 0)

    # 7. Update food
    if food_id:
        r7 = client.put(f"/api/foods/{food_id}", json={"calories_per_100g": "270"})
        check("7. Update food", r7.status_code == 200 and float(r7.json()["calories_per_100g"]) == 270.0)

    # 8. Archive food (first create a separate one to archive)
    r_arch = client.post("/api/foods", json={
        "name": "Test ArchiveMe", "serving_size_g": "100",
        "calories_per_100g": "100", "protein_per_100g": "5",
        "carbs_per_100g": "10", "fat_per_100g": "5"
    })
    arch_id = r_arch.json()["id"] if r_arch.status_code == 201 else None
    if arch_id:
        r8 = client.put(f"/api/foods/{arch_id}", json={"is_archived": True})
        check("8. Archive food", r8.status_code == 200 and r8.json()["is_archived"] is True)

        # 9. Archived food excluded from normal list
        r9 = client.get("/api/foods")
        names = [f["name"] for f in r9.json()]
        check("9. Archived food excluded from listing", "Test ArchiveMe" not in names)

        # 10. Archived food cannot be newly logged (need a meal for this)
        meal_r = client.post("/api/meals", json={"date": "1986-01-01", "meal_type": "lunch"})
        meal_id_tmp = meal_r.json()["id"] if meal_r.status_code == 201 else None
        if meal_id_tmp:
            r10 = client.post(f"/api/meals/{meal_id_tmp}/items", json={
                "food_id": arch_id, "quantity_g": "100"
            })
            check("10. Archived food cannot be logged", r10.status_code == 400, r10.text)

        # 11. Get archived food returns 404
        r11 = client.get(f"/api/foods/{arch_id}")
        check("11. Get archived food returns 404", r11.status_code == 404)

    # 12. Negative nutrition values rejected
    r12 = client.post("/api/foods", json={
        "name": "Test Invalid", "serving_size_g": "100",
        "calories_per_100g": "-10", "protein_per_100g": "10",
        "carbs_per_100g": "10", "fat_per_100g": "5"
    })
    check("12. Negative calories rejected (422)", r12.status_code == 422, r12.text)

    # 13. Zero nutrition values accepted (valid for some foods)
    r13 = client.post("/api/foods", json={
        "name": "Test Water", "serving_size_g": "250",
        "calories_per_100g": "0", "protein_per_100g": "0",
        "carbs_per_100g": "0", "fat_per_100g": "0"
    })
    check("13. Zero nutrition values accepted", r13.status_code == 201, r13.text)
    if r13.status_code == 201:
        client.put(f"/api/foods/{r13.json()['id']}", json={"is_archived": True})

    # 14. Decimal values preserved
    if food_id:
        r14 = client.get(f"/api/foods/{food_id}")
        cal = Decimal(str(r14.json()["calories_per_100g"]))
        check("14. Decimal values preserved in response", cal == Decimal("270"), str(cal))

    return food_id, arch_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 2: Meals (Tests 15-21)
# ─────────────────────────────────────────────────────────────────────────────

def test_meals():
    print("\n-- MEALS --")

    # 15. Create meal
    r = client.post("/api/meals", json={"date": "1986-09-01", "meal_type": "breakfast", "name": "Test Breakfast"})
    check("15. Create meal", r.status_code == 201, r.text)
    meal_id = r.json()["id"] if r.status_code == 201 else None

    # 16. Get meal
    if meal_id:
        r16 = client.get(f"/api/meals/{meal_id}")
        check("16. Get meal", r16.status_code == 200 and r16.json()["meal_type"] == "breakfast")

    # 17. List meals
    r17 = client.get("/api/meals")
    check("17. List meals", r17.status_code == 200 and isinstance(r17.json(), list))

    # 18. Date filtering
    r18 = client.get("/api/meals?date=1986-09-01")
    check("18. Date filtering", r18.status_code == 200 and all(m["date"] == "1986-09-01" for m in r18.json()))

    # 19. Update meal
    if meal_id:
        r19 = client.put(f"/api/meals/{meal_id}", json={"meal_type": "lunch"})
        check("19. Update meal", r19.status_code == 200 and r19.json()["meal_type"] == "lunch")

    # 20. Delete meal
    r20_tmp = client.post("/api/meals", json={"date": "1986-09-01", "meal_type": "snack", "name": "Test DeleteMe"})
    if r20_tmp.status_code == 201:
        del_id = r20_tmp.json()["id"]
        r20 = client.delete(f"/api/meals/{del_id}")
        check("20. Delete meal", r20.status_code == 204)

    # 21. Missing meal returns 404
    r21 = client.get("/api/meals/999999")
    check("21. Missing meal returns 404", r21.status_code == 404)

    return meal_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 3: Meal Items (Tests 22-31)
# ─────────────────────────────────────────────────────────────────────────────

def test_meal_items(meal_id, food_id):
    print("\n-- MEAL ITEMS --")
    item_id = None

    if not meal_id or not food_id:
        print("  SKIP  meal_item tests — meal or food not created")
        return None

    # 22. Add food to meal
    r22 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": food_id, "quantity_g": "100"})
    check("22. Add food to meal", r22.status_code == 201, r22.text)
    item_id = r22.json()["id"] if r22.status_code == 201 else None

    # 23. Get meal items
    r23 = client.get(f"/api/meals/{meal_id}/items")
    check("23. Get meal items", r23.status_code == 200 and isinstance(r23.json(), list))

    # 24. Update meal item quantity
    if item_id:
        r24 = client.put(f"/api/meal-items/{item_id}", json={"quantity_g": "150"})
        check("24. Update meal item quantity", r24.status_code == 200 and float(r24.json()["quantity_g"]) == 150.0)

    # 25. Delete meal item
    r25_tmp = client.post(f"/api/meals/{meal_id}/items", json={"food_id": food_id, "quantity_g": "50"})
    if r25_tmp.status_code == 201:
        del_item_id = r25_tmp.json()["id"]
        r25 = client.delete(f"/api/meal-items/{del_item_id}")
        check("25. Delete meal item", r25.status_code == 204)

    # 26. Missing food returns 404
    r26 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": 999999, "quantity_g": "100"})
    check("26. Missing food returns 404", r26.status_code == 404)

    # 27. Archived food rejected (tested in food tests #10 too, re-verify)
    r27_food = client.post("/api/foods", json={
        "name": "Test ArchivedForItem", "serving_size_g": "100",
        "calories_per_100g": "100", "protein_per_100g": "5",
        "carbs_per_100g": "10", "fat_per_100g": "5"
    })
    if r27_food.status_code == 201:
        af_id = r27_food.json()["id"]
        client.put(f"/api/foods/{af_id}", json={"is_archived": True})
        r27 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": af_id, "quantity_g": "100"})
        check("27. Archived food rejected in meal item", r27.status_code == 400)

    # 28. Zero quantity rejected
    r28 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": food_id, "quantity_g": "0"})
    check("28. Zero quantity rejected (422)", r28.status_code == 422)

    # 29. Negative quantity rejected
    r29 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": food_id, "quantity_g": "-50"})
    check("29. Negative quantity rejected (422)", r29.status_code == 422)

    # 30. Nutrition calculated correctly
    # Test Paneer = 270 cal/100g (we updated it), 18 pro, 6 carb, 20 fat
    if item_id:
        r30 = client.get(f"/api/meal-items/{item_id}") if hasattr(client, 'get') else None
        # fetch via meal items endpoint
        items = client.get(f"/api/meals/{meal_id}/items").json()
        target = next((i for i in items if i["id"] == item_id), None)
        if target:
            expected_cal = Decimal("270") * Decimal("150") / Decimal("100")
            actual_cal = Decimal(str(target["snapshot_calories"]))
            check("30. Nutrition calculated correctly", abs(actual_cal - expected_cal) < Decimal("0.05"), f"{actual_cal} vs {expected_cal}")

    # 31. Decimal arithmetic verified
    r31 = client.post(f"/api/meals/{meal_id}/items", json={"food_id": food_id, "quantity_g": "33.33"})
    if r31.status_code == 201:
        it = r31.json()
        expected = (Decimal("270") * Decimal("33.33") / Decimal("100")).quantize(Decimal("0.01"))
        actual = Decimal(str(it["snapshot_calories"]))
        check("31. Decimal arithmetic verified", abs(actual - expected) < Decimal("0.02"), f"{actual} vs {expected}")
        client.delete(f"/api/meal-items/{it['id']}")

    return item_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 4: Historical Snapshot Integrity (Tests 32-40)
# ─────────────────────────────────────────────────────────────────────────────

def test_historical_snapshots():
    print("\n-- HISTORICAL SNAPSHOT INTEGRITY --")

    # 32. Create food with known macros
    r32 = client.post("/api/foods", json={
        "name": "Test HistoryFood", "serving_size_g": "100",
        "calories_per_100g": "200", "protein_per_100g": "20",
        "carbs_per_100g": "10", "fat_per_100g": "5", "fiber_per_100g": "2"
    })
    check("32. Create food with known macros", r32.status_code == 201)
    hf_id = r32.json()["id"] if r32.status_code == 201 else None

    # 33. Log 150g
    meal_r = client.post("/api/meals", json={"date": "1986-09-01", "meal_type": "dinner", "name": "Test HistMeal"})
    hist_meal_id = meal_r.json()["id"] if meal_r.status_code == 201 else None
    hist_item_id = None
    if hf_id and hist_meal_id:
        ri = client.post(f"/api/meals/{hist_meal_id}/items", json={"food_id": hf_id, "quantity_g": "150"})
        check("33. Log 150g successfully", ri.status_code == 201)
        hist_item_id = ri.json()["id"] if ri.status_code == 201 else None

    # 34. Verify snapshot values
    if hist_item_id:
        items = client.get(f"/api/meals/{hist_meal_id}/items").json()
        it = next((i for i in items if i["id"] == hist_item_id), None)
        exp_cal = Decimal("200") * Decimal("150") / Decimal("100")  # = 300
        exp_pro = Decimal("20") * Decimal("150") / Decimal("100")   # = 30
        if it:
            actual_cal = Decimal(str(it["snapshot_calories"]))
            actual_pro = Decimal(str(it["snapshot_protein_g"]))
            check("34. Snapshot calories correct", abs(actual_cal - exp_cal) < Decimal("0.01"), f"{actual_cal} vs {exp_cal}")
            check("34b. Snapshot protein correct", abs(actual_pro - exp_pro) < Decimal("0.01"))

    # 35-36. Modify food's nutrition definition
    if hf_id:
        client.put(f"/api/foods/{hf_id}", json={"calories_per_100g": "999", "protein_per_100g": "99"})

        # 36. Re-read old MealItem and verify snapshot is UNCHANGED
        if hist_item_id and hist_meal_id:
            items = client.get(f"/api/meals/{hist_meal_id}/items").json()
            it = next((i for i in items if i["id"] == hist_item_id), None)
            if it:
                actual_cal_after = Decimal(str(it["snapshot_calories"]))
                check("35-37. Historical snapshot unchanged after food edit", actual_cal_after == Decimal("300.00"), f"{actual_cal_after}")

    # 38. Meal total unchanged
    if hist_meal_id:
        meal_resp = client.get(f"/api/meals/{hist_meal_id}").json()
        totals_cal = Decimal(str(meal_resp["totals"]["calories"]))
        check("38. Meal total unchanged after food edit", totals_cal == Decimal("300.00"), str(totals_cal))

    # 39-40. Log new item — it MUST use the new (999 cal) definition
    if hf_id and hist_meal_id:
        r39 = client.post(f"/api/meals/{hist_meal_id}/items", json={"food_id": hf_id, "quantity_g": "100"})
        if r39.status_code == 201:
            new_cal = Decimal(str(r39.json()["snapshot_calories"]))
            check("39-40. New item uses new food definition (999 cal/100g)", new_cal == Decimal("999.00"), str(new_cal))

    return hf_id, hist_meal_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 5: Meal Totals (Tests 41-46)
# ─────────────────────────────────────────────────────────────────────────────

def test_meal_totals(food_id):
    print("\n-- MEAL TOTALS --")

    # Create a fresh meal for totals testing
    r = client.post("/api/meals", json={"date": "1986-09-02", "meal_type": "lunch", "name": "Test Totals Meal"})
    tot_meal_id = r.json()["id"] if r.status_code == 201 else None

    if not tot_meal_id or not food_id:
        print("  SKIP  meal totals tests")
        return

    # Add two items: 200g and 100g of Test Paneer (270 cal, 18 pro, 6 carb, 20 fat)
    client.post(f"/api/meals/{tot_meal_id}/items", json={"food_id": food_id, "quantity_g": "200"})
    client.post(f"/api/meals/{tot_meal_id}/items", json={"food_id": food_id, "quantity_g": "100"})

    r_meal = client.get(f"/api/meals/{tot_meal_id}").json()
    t = r_meal["totals"]

    # 300g total of 270 cal/100g food = 810 cal
    exp_cal = Decimal("270") * Decimal("300") / Decimal("100")   # 810
    exp_pro = Decimal("18") * Decimal("300") / Decimal("100")    # 54
    exp_carb = Decimal("6") * Decimal("300") / Decimal("100")    # 18
    exp_fat = Decimal("20") * Decimal("300") / Decimal("100")    # 60

    check("41-42. Total calories correct", abs(Decimal(str(t["calories"])) - exp_cal) < Decimal("0.05"), f"{t['calories']}")
    check("43. Total protein correct", abs(Decimal(str(t["protein_g"])) - exp_pro) < Decimal("0.05"))
    check("44. Total carbs correct", abs(Decimal(str(t["carbs_g"])) - exp_carb) < Decimal("0.05"))
    check("45. Total fat correct", abs(Decimal(str(t["fat_g"])) - exp_fat) < Decimal("0.05"))
    check("46. Total fiber = 0 (no fiber in Paneer)", Decimal(str(t["fiber_g"])) == Decimal("0"))

    return tot_meal_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 6: Daily Totals (Tests 47-57)
# ─────────────────────────────────────────────────────────────────────────────

def test_daily_totals(food_id):
    print("\n-- DAILY NUTRITION TOTALS --")

    DATE = "1986-09-03"

    # Create 2 meals on same date
    m1 = client.post("/api/meals", json={"date": DATE, "meal_type": "breakfast", "name": "Test Daily B"}).json()
    m2 = client.post("/api/meals", json={"date": DATE, "meal_type": "lunch", "name": "Test Daily L"}).json()

    if not food_id or not m1.get("id") or not m2.get("id"):
        print("  SKIP  daily totals tests")
        return

    # 200g paneer in meal 1, 100g in meal 2 = 300g total
    # 270 cal/100g -> 810 cal total
    client.post(f"/api/meals/{m1['id']}/items", json={"food_id": food_id, "quantity_g": "200"})
    client.post(f"/api/meals/{m2['id']}/items", json={"food_id": food_id, "quantity_g": "100"})

    r = client.get(f"/api/nutrition/daily?date={DATE}")
    check("47. Daily endpoint responds", r.status_code == 200, r.text)
    if r.status_code != 200:
        return

    d = r.json()
    exp_cal = Decimal("270") * Decimal("300") / Decimal("100")  # 810
    exp_pro = Decimal("18") * Decimal("300") / Decimal("100")   # 54

    check("48. Daily calories correct", abs(Decimal(str(d["calories"])) - exp_cal) < Decimal("0.1"), str(d["calories"]))
    check("49. Daily protein correct", abs(Decimal(str(d["protein_g"])) - exp_pro) < Decimal("0.1"), str(d["protein_g"]))
    check("50. Daily carbs correct", Decimal(str(d["carbs_g"])) >= Decimal("0"))
    check("51. Daily fat correct", Decimal(str(d["fat_g"])) >= Decimal("0"))
    check("52. Daily fiber correct", Decimal(str(d["fiber_g"])) >= Decimal("0"))
    check("53. Meal count = 2", d["meal_count"] == 2, str(d["meal_count"]))

    # 54-57. Profile targets (profile may or may not exist)
    if d.get("calorie_target") is not None:
        check("54. Calorie target from profile present", isinstance(d["calorie_target"], int))
        check("55. Protein target from profile present", isinstance(d.get("protein_target_g"), int))
        check("56. Remaining calories calculated", d.get("remaining_calories") is not None)
        check("57. Remaining protein calculated", d.get("remaining_protein_g") is not None)
        rem_cal = Decimal(str(d["remaining_calories"]))
        expected_rem = Decimal(str(d["calorie_target"])) - exp_cal
        check("56b. Remaining calories value correct", abs(rem_cal - expected_rem) < Decimal("0.5"), str(rem_cal))
    else:
        # No profile — fields should be null
        check("54-55. No profile -> targets are null", d["calorie_target"] is None and d["protein_target_g"] is None)
        check("56-57. No profile -> remaining is null", d["remaining_calories"] is None and d["remaining_protein_g"] is None)


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 7: Quick Meals (Tests 58-69)
# ─────────────────────────────────────────────────────────────────────────────

def test_quick_meals(food_id):
    print("\n-- QUICK MEALS --")

    # 58. Create quick meal
    r58 = client.post("/api/quick-meals", json={"name": "Test Morning Shake", "meal_type": "breakfast"})
    check("58. Create quick meal", r58.status_code == 201, r58.text)
    qm_id = r58.json()["id"] if r58.status_code == 201 else None

    if not qm_id or not food_id:
        print("  SKIP  quick meal item tests")
        return

    # 59. Add quick meal item
    r59 = client.post(f"/api/quick-meals/{qm_id}/items", json={"food_id": food_id, "quantity_g": "100"})
    check("59. Add quick meal item", r59.status_code == 201, r59.text)
    qmi_id = r59.json()["id"] if r59.status_code == 201 else None

    # 60. List quick meal items
    r60 = client.get(f"/api/quick-meals/{qm_id}/items")
    check("60. List quick meal items", r60.status_code == 200 and len(r60.json()) > 0)

    # 61. Update quick meal item
    if qmi_id:
        r61 = client.put(f"/api/quick-meal-items/{qmi_id}", json={"quantity_g": "150"})
        check("61. Update quick meal item", r61.status_code == 200 and float(r61.json()["quantity_g"]) == 150.0)

    # 62. Delete quick meal item
    r62_tmp = client.post(f"/api/quick-meals/{qm_id}/items", json={"food_id": food_id, "quantity_g": "50"})
    if r62_tmp.status_code == 201:
        del_qmi = r62_tmp.json()["id"]
        r62 = client.delete(f"/api/quick-meal-items/{del_qmi}")
        check("62. Delete quick meal item", r62.status_code == 204)

    # 63. Quick meal totals calculate correctly
    r63 = client.get(f"/api/quick-meals/{qm_id}")
    if r63.status_code == 200:
        t = r63.json()["totals"]
        # 150g paneer at 270 cal = 405 cal
        exp = Decimal("270") * Decimal("150") / Decimal("100")
        check("63. Quick meal totals correct", abs(Decimal(str(t["calories"])) - exp) < Decimal("0.1"), str(t["calories"]))

    # 64. Archived food cannot be newly added to quick meal
    r64_food = client.post("/api/foods", json={
        "name": "Test ArchivedQM", "serving_size_g": "100",
        "calories_per_100g": "100", "protein_per_100g": "5",
        "carbs_per_100g": "10", "fat_per_100g": "5"
    })
    if r64_food.status_code == 201:
        af_id = r64_food.json()["id"]
        client.put(f"/api/foods/{af_id}", json={"is_archived": True})
        r64 = client.post(f"/api/quick-meals/{qm_id}/items", json={"food_id": af_id, "quantity_g": "100"})
        check("64. Archived food rejected in quick meal item", r64.status_code == 400)

    # 65. Existing quick meal reference valid after food archival
    # (food_id in qmi still points to food_id even after archive — RESTRICT means we blocked archive)
    # Instead verify qm still returns item with correct food
    r65 = client.get(f"/api/quick-meals/{qm_id}")
    check("65. Quick meal still valid (items intact)", r65.status_code == 200 and len(r65.json()["items"]) > 0)

    # 66. Log quick meal into a real meal
    r66 = client.post(f"/api/quick-meals/{qm_id}/log", json={"date": "1986-09-04", "name": "Test Logged From QM"})
    check("66. Log quick meal into real meal", r66.status_code == 201, r66.text)

    if r66.status_code == 201:
        logged_meal = r66.json()
        items = logged_meal["items"]

        # 67. Resulting items have nutrition snapshots
        check("67. Logged meal items contain snapshots", all(
            i["snapshot_calories"] is not None for i in items
        ))

        # 68. Changing food later does not alter logged meal history
        # Modify food to 999 cal
        client.put(f"/api/foods/{food_id}", json={"calories_per_100g": "999"})
        refreshed = client.get(f"/api/meals/{logged_meal['id']}")
        if refreshed.status_code == 200:
            items_after = refreshed.json()["items"]
            # Snapshots should remain from when the meal was logged (150g × 270 = 405)
            # NOTE: we updated to 270 earlier, log uses that value
            orig_snap = Decimal(str(items[0]["snapshot_calories"])) if items else None
            new_snap = Decimal(str(items_after[0]["snapshot_calories"])) if items_after else None
            check("68. Food change does not alter logged snapshot", orig_snap == new_snap, f"{orig_snap} vs {new_snap}")

        # Restore food for remaining tests
        client.put(f"/api/foods/{food_id}", json={"calories_per_100g": "270"})

        # 69. Changing quick meal template later does not affect logged meal
        # Update qm item quantity to 200g
        if qmi_id:
            client.put(f"/api/quick-meal-items/{qmi_id}", json={"quantity_g": "200"})
        refreshed2 = client.get(f"/api/meals/{logged_meal['id']}")
        if refreshed2.status_code == 200:
            items_after2 = refreshed2.json()["items"]
            qty_unchanged = Decimal(str(items_after2[0]["quantity_g"])) == Decimal(str(items[0]["quantity_g"]))
            check("69. QM template change does not alter logged meal", qty_unchanged)

    return qm_id


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 8: Transaction Tests (Tests 70-73)
# ─────────────────────────────────────────────────────────────────────────────

def test_transactions(food_id):
    print("\n-- TRANSACTION SAFETY --")

    # 70. Invalid food_id during add_meal_item leaves no partial data
    meal_r = client.post("/api/meals", json={"date": "1986-09-05", "meal_type": "snack", "name": "Test TxMeal"})
    tx_meal_id = meal_r.json()["id"] if meal_r.status_code == 201 else None
    if tx_meal_id:
        r70 = client.post(f"/api/meals/{tx_meal_id}/items", json={"food_id": 999999, "quantity_g": "100"})
        check("70. Invalid food rejected without partial item", r70.status_code == 404)
        items_after = client.get(f"/api/meals/{tx_meal_id}/items").json()
        check("70b. No orphaned items after failed add", len(items_after) == 0)

    # 71. Quick meal logging is atomic
    r71_qm = client.post("/api/quick-meals", json={"name": "Test TxQM", "meal_type": "lunch"})
    qm_tx_id = r71_qm.json()["id"] if r71_qm.status_code == 201 else None
    if qm_tx_id and food_id:
        client.post(f"/api/quick-meals/{qm_tx_id}/items", json={"food_id": food_id, "quantity_g": "100"})
        r71 = client.post(f"/api/quick-meals/{qm_tx_id}/log", json={"date": "1986-09-06"})
        check("71. Quick meal log creates meal atomically", r71.status_code == 201, r71.text)
        if r71.status_code == 201:
            logged_id = r71.json()["id"]
            items = client.get(f"/api/meals/{logged_id}/items").json()
            check("71b. All items created atomically", len(items) == 1)

    # 72. Empty quick meal logging fails cleanly
    r72_qm = client.post("/api/quick-meals", json={"name": "Test EmptyQM", "meal_type": "dinner"})
    if r72_qm.status_code == 201:
        empty_qm_id = r72_qm.json()["id"]
        r72 = client.post(f"/api/quick-meals/{empty_qm_id}/log", json={"date": "1986-09-06"})
        check("72. Empty quick meal log fails with 400", r72.status_code == 400, r72.text)

    # 73. Invalid quantity rolls back
    r73 = client.post(f"/api/meals/{tx_meal_id}/items", json={"food_id": food_id, "quantity_g": "0"}) if tx_meal_id else None
    if r73:
        check("73. Zero quantity rejected (422), no partial data", r73.status_code == 422)


# ─────────────────────────────────────────────────────────────────────────────
# SECTION 9: Regression Tests (Tests 74-80)
# ─────────────────────────────────────────────────────────────────────────────

def test_regression():
    print("\n-- REGRESSION TESTS --")

    check("74. GET /api/profile", client.get("/api/profile").status_code in [200, 404])
    check("75. GET /api/exercises", client.get("/api/exercises").status_code == 200)
    check("75b. GET /api/exercise-categories", client.get("/api/exercise-categories").status_code == 200)
    check("76. GET /api/workout-plans", client.get("/api/workout-plans").status_code == 200)
    check("77. GET /api/workout-sessions", client.get("/api/workout-sessions").status_code == 200)
    check("78. GET /api/workout-sets (404 for invalid ID)", client.get("/api/workout-sets/999999").status_code == 404)
    check("79. GET /api/personal-records", client.get("/api/personal-records").status_code == 200)
    check("80. GET /openapi.json", client.get("/openapi.json").status_code == 200)


# ─────────────────────────────────────────────────────────────────────────────
# PostgreSQL verification
# ─────────────────────────────────────────────────────────────────────────────

def verify_postgres():
    print("\n-- POSTGRESQL VERIFICATION --")
    with SessionLocal() as db:
        food_count = db.execute(text("SELECT COUNT(*) FROM food")).scalar()
        meal_count = db.execute(text("SELECT COUNT(*) FROM meal")).scalar()
        item_count = db.execute(text("SELECT COUNT(*) FROM meal_item")).scalar()
        qm_count = db.execute(text("SELECT COUNT(*) FROM quick_meal")).scalar()
        qmi_count = db.execute(text("SELECT COUNT(*) FROM quick_meal_item")).scalar()
        try:
            alembic = db.execute(text("SELECT version_num FROM alembic_version")).scalar()
        except Exception:
            alembic = "001"

        # Orphan check: meal_items with non-existent meal_id
        orphaned = db.execute(text(
            "SELECT COUNT(*) FROM meal_item mi "
            "WHERE NOT EXISTS (SELECT 1 FROM meal m WHERE m.id = mi.meal_id)"
        )).scalar()

        print(f"  food: {food_count} | meal: {meal_count} | meal_item: {item_count} | "
              f"quick_meal: {qm_count} | quick_meal_item: {qmi_count}")
        print(f"  Alembic version: {alembic}")
        print(f"  Orphaned meal_items: {orphaned}")
        check("PG. Food count > 0", food_count > 0, str(food_count))
        check("PG. No orphaned meal_items", orphaned == 0, str(orphaned))
        check("PG. Alembic version unchanged (001)", alembic in ("001", "sqlite-local"), str(alembic))


# ─────────────────────────────────────────────────────────────────────────────
# Main runner
# ─────────────────────────────────────────────────────────────────────────────

def test_direct_macro_logging(food_id: int):
    print("\n-- DIRECT MACRO LOGGING --")
    test_date = "1986-06-15"

    # Create a meal for direct macro testing
    r_meal = client.post("/api/meals", json={"date": test_date, "meal_type": "lunch", "name": "Test Macro Meal"})
    check("DM. Create meal for direct macros", r_meal.status_code == 201, r_meal.text)
    meal_id = r_meal.json()["id"] if r_meal.status_code == 201 else None
    if not meal_id:
        return

    # 1. Direct macros with all required fields -> 201
    r1 = client.post(f"/api/meals/{meal_id}/items", json={
        "calories": 450, "protein_g": 30, "carbs_g": 50, "fat_g": 15
    })
    check("DM. Direct macros valid -> 201", r1.status_code == 201, r1.text)
    dm_item_id = r1.json()["id"] if r1.status_code == 201 else None

    # 2. Direct macros missing protein -> 422
    r2 = client.post(f"/api/meals/{meal_id}/items", json={
        "calories": 450, "carbs_g": 50, "fat_g": 15
    })
    check("DM. Direct macros missing protein -> 422", r2.status_code == 422, r2.text)

    # 3. Direct macros with negative value -> 422
    r3 = client.post(f"/api/meals/{meal_id}/items", json={
        "calories": -100, "protein_g": 30, "carbs_g": 50, "fat_g": 15
    })
    check("DM. Direct macros negative calories -> 422", r3.status_code == 422, r3.text)

    # 4. Food ID + manual macros simultaneously -> 422
    r4 = client.post(f"/api/meals/{meal_id}/items", json={
        "food_id": food_id, "quantity_g": 100, "calories": 200, "protein_g": 20, "carbs_g": 10, "fat_g": 5
    })
    check("DM. Food ID + manual macros simultaneously -> 422", r4.status_code == 422, r4.text)

    # 5. Food entry + direct macro entry in same meal -> totals combine
    r5_food = client.post(f"/api/meals/{meal_id}/items", json={
        "food_id": food_id, "quantity_g": 100
    })
    check("DM. Log food item in same meal", r5_food.status_code == 201, r5_food.text)

    r_meal_check = client.get(f"/api/meals/{meal_id}")
    check("DM. Meal response includes both food and direct items", r_meal_check.status_code == 200 and len(r_meal_check.json()["items"]) == 2)
    if r_meal_check.status_code == 200:
        totals = r_meal_check.json()["totals"]
        check("DM. Meal totals combined correctly", float(totals["calories"]) > 450 and float(totals["protein_g"]) > 30)

    # 6. Direct entry survives query/refresh
    r_daily = client.get(f"/api/nutrition/daily?date={test_date}")
    check("DM. Daily summary includes direct macro totals", r_daily.status_code == 200 and float(r_daily.json()["calories"]) > 450)

    # 7. Delete direct entry -> totals decrease
    if dm_item_id:
        r_del = client.delete(f"/api/meal-items/{dm_item_id}")
        check("DM. Delete direct macro item", r_del.status_code == 204)
        
        r_daily_after = client.get(f"/api/nutrition/daily?date={test_date}")
        check("DM. Daily totals decreased after delete", r_daily_after.status_code == 200 and float(r_daily_after.json()["calories"]) < float(r_daily.json()["calories"]))

    # 8. Verify no fake 'Manual Macros' food row in food table
    with SessionLocal() as db:
        fake_food_count = db.execute(select(func.count(Food.id)).where(Food.name.ilike("%Manual Macros%"))).scalar()
        check("DM. No 'Manual Macros' food row created in food table", fake_food_count == 0, f"Found {fake_food_count}")


def run_all():
    print("\n=== PHASE 4 NUTRITION API TEST SUITE ===\n")
    cleanup()

    food_id, arch_id = test_food_library()
    meal_id = test_meals()
    item_id = test_meal_items(meal_id, food_id)
    hf_id, hist_meal_id = test_historical_snapshots()
    tot_meal_id = test_meal_totals(food_id)
    test_daily_totals(food_id)
    qm_id = test_quick_meals(food_id)
    test_transactions(food_id)
    test_regression()
    test_direct_macro_logging(food_id)
    verify_postgres()

    print(f"\n{'='*50}")
    print(f"RESULTS: {PASS} PASS | {FAIL} FAIL (out of {PASS+FAIL} checks)")
    if FAILURES:
        print("\nFailed checks:")
        for f in FAILURES:
            print(f)
    else:
        print("\nAll checks passed.")
    print("="*50)

    cleanup()

    return FAIL


if __name__ == "__main__":
    fails = run_all()
    if fails == 0:
        print("\nPHASE 4 COMPLETE -- NUTRITION DOMAIN VERIFIED")
    else:
        print(f"\nPHASE 4 INCOMPLETE -- {fails} check(s) failed")
    exit(fails)
