"""
Phase 9 Test Suite — Analytics + ChatGPT Export
Uses live PostgreSQL database (same pattern as Phases 6-7).

Tests:
  - Empty database (graceful empty responses)
  - 7-day and 30-day reports
  - Partial data (weight only, nutrition only, etc.)
  - Multiple water logs per day
  - Historical nutrition snapshots (uses stored values, not current food)
  - Canonical daily weight
  - Volume by exercise type (weighted, bodyweight, bodyweight_weighted, timed)
  - Warmup set exclusion from volume
  - PR data in period
  - Weekly aggregation
  - Adherence calculations
  - Insufficient-data observations
  - Date boundaries (future records excluded)
  - Report schema completeness
"""
import datetime
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import text

from app.database import SessionLocal
from app.main import app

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


# ─── date constants ───────────────────────────────────────────────────────────
# Use 1985 dates to avoid colliding with any real production data
BASE = datetime.date(1985, 3, 1)

def d(offset: int) -> str:
    """Return ISO date string at BASE + offset days."""
    return (BASE + datetime.timedelta(days=offset)).isoformat()


# ─────────────────────────────────────────────────────────────────────────────
# Setup helpers
# ─────────────────────────────────────────────────────────────────────────────

def _seed_profile_if_missing(db):
    """Ensure profile row exists (single-row table)."""
    row = db.execute(text("SELECT id FROM profile WHERE id=1")).fetchone()
    if not row:
        db.execute(text("""
            INSERT INTO profile (id, name, date_of_birth, sex, height_cm, target_weight_kg,
                                 activity_level, primary_goal, training_days_per_week,
                                 workout_preference, daily_calorie_target, daily_protein_target_g,
                                 daily_water_target_ml)
            VALUES (1, 'Test', '1990-01-01', 'male', 175.0, 70.0,
                    'moderately_active', 'fat_loss', 4,
                    'weights', 2000, 150, 2500)
        """))
        db.commit()


def cleanup():
    """Delete all test data in the 1985-03 date range."""
    with SessionLocal() as db:
        test_dates_sql = "date >= '1985-03-01' AND date <= '1985-04-30'"
        db.execute(text(f"DELETE FROM weight_entry WHERE {test_dates_sql}"))
        db.execute(text(f"DELETE FROM water_log WHERE {test_dates_sql}"))
        db.execute(text(f"DELETE FROM recovery_log WHERE {test_dates_sql}"))
        db.execute(text(f"DELETE FROM activity_log WHERE {test_dates_sql}"))
        db.execute(text("""
            DELETE FROM meal_item WHERE meal_id IN
            (SELECT id FROM meal WHERE date >= '1985-03-01' AND date <= '1985-04-30')
        """))
        db.execute(text("DELETE FROM meal WHERE date >= '1985-03-01' AND date <= '1985-04-30'"))
        db.execute(text("""
            DELETE FROM workout_set WHERE session_id IN
            (SELECT id FROM workout_session WHERE date >= '1985-03-01' AND date <= '1985-04-30')
        """))
        db.execute(text("DELETE FROM workout_session WHERE date >= '1985-03-01' AND date <= '1985-04-30'"))
        db.execute(text("DELETE FROM profile WHERE name = 'Test'"))
        db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# 1. EMPTY DATABASE — graceful empty response
# ─────────────────────────────────────────────────────────────────────────────

def test_empty_database():
    print("\n-- EMPTY DATABASE --")
    end = d(6)  # 7-day window ending at BASE+6
    r = client.get(f"/api/analytics/report?days=7&end_date=end")
    # Use a date far in the past (1985) that should have no real data
    r = client.get(f"/api/analytics/report?days=7&end_date={end}")
    check("1. Report returns 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    check("2. period.days = 7", data["period"]["days"] == 7)
    check("3. period.start_date correct", data["period"]["start_date"] == d(0))
    check("4. body.days_logged = 0", data["body"]["days_logged"] == 0)
    check("5. body.first_weight_kg = null", data["body"]["first_weight_kg"] is None)
    check("6. nutrition.days_logged = 0", data["nutrition"]["days_logged"] == 0)
    check("7. training.total_sessions = 0", data["training"]["total_sessions"] == 0)
    check("8. recovery.days_logged = 0", data["recovery"]["days_logged"] == 0)
    check("9. activity.days_logged = 0", data["activity"]["days_logged"] == 0)
    check("10. hydration.days_with_logs = 0", data["hydration"]["days_with_logs"] == 0)
    check("11. adherence.total_days = 7", data["adherence"]["total_days"] == 7)
    check("12. weekly is a list", isinstance(data["weekly"], list))
    check("13. observations is a list", isinstance(data["observations"], list))
    check("14. data_limitations is a list", isinstance(data["data_limitations"], list))
    # When weight missing, data_limitations should mention it
    has_weight_limitation = any("weight" in lim.lower() for lim in data["data_limitations"])
    check("15. data_limitations mentions missing weight", has_weight_limitation)


# ─────────────────────────────────────────────────────────────────────────────
# 2. WEIGHT ANALYTICS
# ─────────────────────────────────────────────────────────────────────────────

def test_weight_analytics():
    print("\n-- WEIGHT ANALYTICS --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        # 7 weight entries over 7 days: 70.0 → 69.4 (decreasing)
        for i in range(7):
            weight = 70.0 - i * 0.1
            db.execute(text(f"""
                INSERT INTO weight_entry (date, weight_kg, logged_at)
                VALUES ('{d(i)}', {weight}, NOW())
            """))
        db.commit()

    end = d(6)
    r = client.get(f"/api/analytics/report?days=7&end_date={end}")
    check("16. Report 200 with weight data", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    body = data["body"]
    check("17. body.days_logged = 7", body["days_logged"] == 7)
    check("18. body.first_weight_kg = 70.00", str(body["first_weight_kg"]) == "70.00")
    check("19. body.latest_weight_kg = 69.40", str(body["latest_weight_kg"]) == "69.40")
    check("20. body.change_kg is negative", body["change_kg"] is not None and float(body["change_kg"]) < 0)
    check("21. body.average_weight_kg present", body["average_weight_kg"] is not None)
    check("22. body.min_weight_kg <= first", float(body["min_weight_kg"]) <= float(body["first_weight_kg"]))
    check("23. body.max_weight_kg >= latest", float(body["max_weight_kg"]) >= float(body["latest_weight_kg"]))
    check("24. trend_direction = down", body["trend_direction"] == "down")
    check("25. bmi computed (profile has height)", body["bmi"] is not None)


# ─────────────────────────────────────────────────────────────────────────────
# 3. CANONICAL DAILY WEIGHT — multiple entries same day
# ─────────────────────────────────────────────────────────────────────────────

def test_canonical_weight():
    print("\n-- CANONICAL DAILY WEIGHT --")
    test_date = d(10)
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        # Two entries same day — only one should be canonical (first logged)
        db.execute(text(f"""
            INSERT INTO weight_entry (date, weight_kg, logged_at)
            VALUES ('{test_date}', 72.5, '1985-03-11 07:00:00+00'),
                   ('{test_date}', 73.0, '1985-03-11 20:00:00+00')
        """))
        db.commit()

    r = client.get(f"/api/analytics/report?days=1&end_date={test_date}")
    check("26. Report 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    body = data["body"]
    check("27. Only 1 canonical weight per day", body["days_logged"] == 1)
    # Canonical is the most-recently-logged entry per our implementation
    # (ordered date ASC, logged_at DESC → first pick is most recent log)
    # Canonical is earliest logged reading on that date (07:00 entry = 72.50)
    check("28. Canonical weight is earliest logged reading (72.50)", 
          str(body["first_weight_kg"]) == "72.50", f"got {body['first_weight_kg']}")


# ─────────────────────────────────────────────────────────────────────────────
# 4. NUTRITION ANALYTICS — snapshot integrity
# ─────────────────────────────────────────────────────────────────────────────

def test_nutrition_analytics():
    print("\n-- NUTRITION ANALYTICS --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        # Create a food
        food_id = db.execute(text("""
            INSERT INTO food (name, serving_size_g, calories_per_100g, protein_per_100g,
                              carbs_per_100g, fat_per_100g, is_favourite, is_archived)
            VALUES ('Test Chicken', 100, 165, 31, 0, 3.6, false, false)
            RETURNING id
        """)).scalar()
        db.commit()

        # Log meals for 5 days in the 7-day window (days 0-4)
        for i in range(5):
            meal_date = d(i + 20)  # offset 20 to avoid overlap with weight tests
            meal_id = db.execute(text(f"""
                INSERT INTO meal (date, meal_type, logged_at)
                VALUES ('{meal_date}', 'lunch', NOW())
                RETURNING id
            """)).scalar()
            # 200g = 330 kcal, 62g protein, 0 carbs, 7.2g fat
            db.execute(text(f"""
                INSERT INTO meal_item (meal_id, food_id, quantity_g,
                    snapshot_calories, snapshot_protein_g, snapshot_carbs_g,
                    snapshot_fat_g, snapshot_fiber_g, logged_at)
                VALUES ({meal_id}, {food_id}, 200,
                    330, 62, 0, 7.2, NULL, NOW())
            """))
        db.commit()

    end = d(26)  # 7-day window ending at d(26), so d(20)-d(26)
    r = client.get(f"/api/analytics/report?days=7&end_date={end}")
    check("29. Report 200 with nutrition", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    nut = data["nutrition"]
    check("30. nutrition.days_logged = 5", nut["days_logged"] == 5)
    check("31. avg_calories = 330.00", str(nut["avg_calories"]) == "330.00")
    check("32. avg_protein_g = 62.00", str(nut["avg_protein_g"]) == "62.00")
    # Read actual profile to get targets dynamically
    with SessionLocal() as db:
        profile_row = db.execute(text("SELECT daily_calorie_target, daily_protein_target_g FROM profile WHERE id=1")).fetchone()
    actual_cal_target = profile_row[0] if profile_row else None
    actual_prot_target = profile_row[1] if profile_row else None
    check("33. target_calories from profile", nut["target_calories"] == actual_cal_target, f"got {nut['target_calories']} expected {actual_cal_target}")
    check("34. target_protein_g from profile", nut["target_protein_g"] == actual_prot_target, f"got {nut['target_protein_g']} expected {actual_prot_target}")
    check("35. avg_protein_gap_g is positive (deficit)", 
          nut["avg_protein_gap_g"] is not None and float(nut["avg_protein_gap_g"]) > 0)
    # Protein target >> 62g avg — no day hits target
    check("36. protein_target_hit_days = 0", nut["protein_target_hit_days"] == 0)
    check("37. data_limitations mentions nutrition missing days", 
          any("nutrition" in lim.lower() for lim in data["data_limitations"]))


# ─────────────────────────────────────────────────────────────────────────────
# 5. MULTIPLE WATER LOGS PER DAY
# ─────────────────────────────────────────────────────────────────────────────

def test_water_multiple_per_day():
    print("\n-- WATER: MULTIPLE LOGS PER DAY --")
    # Get actual water target from profile
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        water_row = db.execute(text("SELECT daily_water_target_ml FROM profile WHERE id=1")).fetchone()
        actual_water_target = water_row[0] if water_row else 2500
        # Day 30: 3 logs = 750ml (below target)
        # Day 31: 1 log = actual_water_target + 100ml (above target)
        high_amount = actual_water_target + 100
        db.execute(text(f"""
            INSERT INTO water_log (date, amount_ml, logged_at)
            VALUES ('{d(30)}', 250, NOW()),
                   ('{d(30)}', 250, NOW()),
                   ('{d(30)}', 250, NOW()),
                   ('{d(31)}', {high_amount}, NOW())
        """))
        db.commit()

    end = d(31)
    r = client.get(f"/api/analytics/report?days=2&end_date={end}")
    check("38. Report 200 with water data", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    hyd = data["hydration"]
    check("39. days_with_logs = 2", hyd["days_with_logs"] == 2)
    check("40. highest_day_ml = target+100", hyd["highest_day_ml"] == actual_water_target + 100)
    check("41. lowest_day_ml = 750", hyd["lowest_day_ml"] == 750)
    # avg = (750 + actual_water_target + 100) / 2
    expected_avg = (750 + actual_water_target + 100) / 2
    check("42. avg_daily_water_ml computed", hyd["avg_daily_water_ml"] is not None)
    # Only day 31 hits target
    check("43. target_hit_days = 1", hyd["target_hit_days"] == 1, f"got {hyd['target_hit_days']}")
    check("44. target_hit_pct = 50.0", str(hyd["target_hit_pct"]) == "50.0", f"got {hyd['target_hit_pct']}")


# ─────────────────────────────────────────────────────────────────────────────
# 6. TRAINING VOLUME BY EXERCISE TYPE
# ─────────────────────────────────────────────────────────────────────────────

def test_training_volume():
    print("\n-- TRAINING VOLUME BY EXERCISE TYPE --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)

        # Create exercises (use IF NOT EXISTS via ON CONFLICT)
        db.execute(text("""
            INSERT INTO exercise (name, exercise_type, is_unilateral, is_archived)
            VALUES ('Test Bench Press', 'weighted', false, false)
            ON CONFLICT (name) DO NOTHING
        """))
        db.execute(text("""
            INSERT INTO exercise (name, exercise_type, is_unilateral, is_archived)
            VALUES ('Test Push Up', 'bodyweight', false, false)
            ON CONFLICT (name) DO NOTHING
        """))
        db.execute(text("""
            INSERT INTO exercise (name, exercise_type, is_unilateral, is_archived)
            VALUES ('Test Plank', 'timed', false, false)
            ON CONFLICT (name) DO NOTHING
        """))
        db.commit()

        weighted_ex = db.execute(text("SELECT id FROM exercise WHERE name='Test Bench Press'")).scalar()
        bw_ex = db.execute(text("SELECT id FROM exercise WHERE name='Test Push Up'")).scalar()
        timed_ex = db.execute(text("SELECT id FROM exercise WHERE name='Test Plank'")).scalar()

        # Create session
        session_id = db.execute(text(f"""
            INSERT INTO workout_session (date, started_at, ended_at, name)
            VALUES ('{d(40)}', NOW(), NOW(), 'Test Session')
            RETURNING id
        """)).scalar()
        db.commit()

        # Weighted set: 80kg × 5 reps = 400 kg volume (not warmup)
        db.execute(text(f"""
            INSERT INTO workout_set (session_id, exercise_id, set_number, weight_kg, reps, is_warmup, logged_at)
            VALUES ({session_id}, {weighted_ex}, 1, 80.0, 5, false, NOW())
        """))
        # Warmup set: 60kg × 5 — should be EXCLUDED from volume
        db.execute(text(f"""
            INSERT INTO workout_set (session_id, exercise_id, set_number, weight_kg, reps, is_warmup, logged_at)
            VALUES ({session_id}, {weighted_ex}, 0, 60.0, 5, true, NOW())
        """))
        # Bodyweight set: bodyweight_kg=75, 10 reps = 750 kg volume
        db.execute(text(f"""
            INSERT INTO workout_set (session_id, exercise_id, set_number, bodyweight_kg, reps, is_warmup, logged_at)
            VALUES ({session_id}, {bw_ex}, 1, 75.0, 10, false, NOW())
        """))
        # Timed set: 60 seconds — no volume, counts duration
        db.execute(text(f"""
            INSERT INTO workout_set (session_id, exercise_id, set_number, duration_seconds, is_warmup, logged_at)
            VALUES ({session_id}, {timed_ex}, 1, 60, false, NOW())
        """))
        db.commit()

    end = d(40)
    r = client.get(f"/api/analytics/report?days=1&end_date={end}")
    check("45. Report 200 with training", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    training = data["training"]
    check("46. total_sessions = 1", training["total_sessions"] == 1)
    check("47. total_sets = 4 (including warmup)", training["total_sets"] == 4)
    check("48. unique_exercises = 3", training["unique_exercises"] == 3)
    # Volume: 80*5 + 75*10 = 400 + 750 = 1150 kg (warmup excluded)
    check("49. total_volume_kg = 1150.00", str(training["total_volume_kg"]) == "1150.00")
    # Duration: 60 seconds (timed set)
    check("50. total_duration_seconds = 60", training["total_duration_seconds"] == 60)


# ─────────────────────────────────────────────────────────────────────────────
# 7. PR DATA IN PERIOD
# ─────────────────────────────────────────────────────────────────────────────

def test_pr_in_period():
    print("\n-- PR IN PERIOD --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)

        # Get or create an exercise
        ex_id = db.execute(text("""
            SELECT id FROM exercise WHERE name = 'Test Bench Press' LIMIT 1
        """)).scalar()
        if not ex_id:
            ex_id = db.execute(text("""
                INSERT INTO exercise (name, exercise_type, is_unilateral, is_archived)
                VALUES ('Test Bench Press 2', 'weighted', false, false)
                RETURNING id
            """)).scalar()
            db.commit()

        # Insert PR achieved on d(40)
        db.execute(text(f"""
            INSERT INTO personal_record (exercise_id, pr_type, value, achieved_on, updated_at)
            VALUES ({ex_id}, 'max_weight_kg', 82.5, '{d(40)}', NOW())
            ON CONFLICT (exercise_id, pr_type) DO UPDATE SET value=82.5, achieved_on='{d(40)}'
        """))
        db.commit()

    end = d(40)
    r = client.get(f"/api/analytics/report?days=1&end_date={end}")
    check("51. Report 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    strength = data["strength"]
    check("52. PRs in period >= 1", strength["total_prs_in_period"] >= 1)
    check("53. prs_in_period is a list", isinstance(strength["prs_in_period"], list))
    if strength["prs_in_period"]:
        pr = strength["prs_in_period"][0]
        check("54. PR has exercise_name", "exercise_name" in pr)
        check("55. PR has pr_type", "pr_type" in pr)
        check("56. PR has value", "value" in pr)
        check("57. PR has achieved_on", "achieved_on" in pr)


# ─────────────────────────────────────────────────────────────────────────────
# 8. RECOVERY ANALYTICS
# ─────────────────────────────────────────────────────────────────────────────

def test_recovery_analytics():
    print("\n-- RECOVERY ANALYTICS --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        for i in range(5):
            db.execute(text(f"""
                INSERT INTO recovery_log (date, sleep_duration_minutes, sleep_quality,
                    energy_score, soreness_score, stress_score, mood_score, logged_at)
                VALUES ('{d(50 + i)}', {420 + i*10}, 4, 7, 5, 4, 8, NOW())
                ON CONFLICT (date) DO UPDATE SET sleep_duration_minutes=EXCLUDED.sleep_duration_minutes,
                    sleep_quality=EXCLUDED.sleep_quality, energy_score=EXCLUDED.energy_score,
                    soreness_score=EXCLUDED.soreness_score, stress_score=EXCLUDED.stress_score,
                    mood_score=EXCLUDED.mood_score
            """))
        db.commit()

    end = d(54)
    r = client.get(f"/api/analytics/report?days=5&end_date={end}")
    check("58. Report 200 with recovery", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    rec = data["recovery"]
    check("59. recovery.days_logged = 5", rec["days_logged"] == 5)
    check("60. avg_sleep_minutes present", rec["avg_sleep_minutes"] is not None)
    check("61. avg_energy = 7.0", str(rec["avg_energy"]) == "7.0")
    check("62. avg_soreness = 5.0", str(rec["avg_soreness"]) == "5.0")
    check("63. avg_sleep_quality = 4.0", str(rec["avg_sleep_quality"]) == "4.0")


# ─────────────────────────────────────────────────────────────────────────────
# 9. ACTIVITY ANALYTICS
# ─────────────────────────────────────────────────────────────────────────────

def test_activity_analytics():
    print("\n-- ACTIVITY ANALYTICS --")
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        for i in range(3):
            db.execute(text(f"""
                INSERT INTO activity_log (date, steps, active_minutes, logged_at)
                VALUES ('{d(60 + i)}', {8000 + i*1000}, {30 + i*10}, NOW())
                ON CONFLICT (date) DO UPDATE SET steps=EXCLUDED.steps, active_minutes=EXCLUDED.active_minutes
            """))
        db.commit()

    end = d(62)
    r = client.get(f"/api/analytics/report?days=3&end_date={end}")
    check("64. Report 200 with activity", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    act = data["activity"]
    check("65. activity.days_logged = 3", act["days_logged"] == 3)
    check("66. total_steps = 27000", act["total_steps"] == 27000)
    check("67. avg_steps = 9000.0", str(act["avg_steps"]) == "9000.0")
    check("68. total_active_minutes = 120", act["total_active_minutes"] == 120)
    check("69. avg_active_minutes = 40.0", str(act["avg_active_minutes"]) == "40.0")


# ─────────────────────────────────────────────────────────────────────────────
# 10. ADHERENCE CALCULATIONS
# ─────────────────────────────────────────────────────────────────────────────

def test_adherence():
    print("\n-- ADHERENCE CALCULATIONS --")
    # 7-day window: d(70) to d(76)
    # weight: 4 days, workout: 3 days, nutrition: 5 days
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        for i in range(4):
            db.execute(text(f"""
                INSERT INTO weight_entry (date, weight_kg, logged_at)
                VALUES ('{d(70 + i)}', 71.0, NOW())
            """))
        for i in range(3):
            session_id = db.execute(text(f"""
                INSERT INTO workout_session (date, started_at, ended_at)
                VALUES ('{d(70 + i)}', NOW(), NOW())
                RETURNING id
            """)).scalar()
        for i in range(5):
            db.execute(text(f"""
                INSERT INTO meal (date, meal_type, logged_at)
                VALUES ('{d(70 + i)}', 'lunch', NOW())
            """))
        db.commit()

    end = d(76)
    r = client.get(f"/api/analytics/report?days=7&end_date={end}")
    check("70. Report 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    adh = data["adherence"]
    check("71. total_days = 7", adh["total_days"] == 7)
    check("72. weight_days = 4", adh["weight_days"] == 4)
    check("73. workout_days = 3", adh["workout_days"] == 3)
    check("74. nutrition_days = 5", adh["nutrition_days"] == 5)
    check("75. weight_pct = 57.1", str(adh["weight_pct"]) == "57.1")
    check("76. workout_pct = 42.9", str(adh["workout_pct"]) == "42.9")
    check("77. nutrition_pct = 71.4", str(adh["nutrition_pct"]) == "71.4")
    check("78. definition in response", "definition" in adh and len(adh["definition"]) > 0)


# ─────────────────────────────────────────────────────────────────────────────
# 11. WEEKLY AGGREGATION
# ─────────────────────────────────────────────────────────────────────────────

def test_weekly_aggregation():
    print("\n-- WEEKLY AGGREGATION --")
    # 14-day window: d(80) to d(93)
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        for i in range(14):
            db.execute(text(f"""
                INSERT INTO weight_entry (date, weight_kg, logged_at)
                VALUES ('{d(80 + i)}', {69.0 + i * 0.1}, NOW())
            """))
        db.commit()

    end = d(93)
    r = client.get(f"/api/analytics/report?days=14&end_date={end}")
    check("79. Report 200 with weekly", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    check("80. weekly is non-empty list", isinstance(data["weekly"], list) and len(data["weekly"]) >= 1)
    if data["weekly"]:
        w = data["weekly"][0]
        check("81. weekly has week_start", "week_start" in w)
        check("82. weekly has week_end", "week_end" in w)
        check("83. weekly has avg_weight_kg", "avg_weight_kg" in w)
        check("84. weekly avg_weight_kg not null", w["avg_weight_kg"] is not None)


# ─────────────────────────────────────────────────────────────────────────────
# 12. FUTURE RECORDS EXCLUDED
# ─────────────────────────────────────────────────────────────────────────────

def test_future_records_excluded():
    print("\n-- FUTURE RECORDS EXCLUDED --")
    # end_date = d(100), but we add a weight at d(101) (one day after)
    with SessionLocal() as db:
        _seed_profile_if_missing(db)
        db.execute(text(f"""
            INSERT INTO weight_entry (date, weight_kg, logged_at)
            VALUES ('{d(99)}', 72.0, NOW()),
                   ('{d(101)}', 100.0, NOW())  -- future entry, should be excluded
        """))
        db.commit()

    end = d(100)
    r = client.get(f"/api/analytics/report?days=2&end_date={end}")
    check("85. Report 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    body = data["body"]
    # Only d(99) is in range [d(99), d(100)]
    check("86. Future weight excluded (days_logged=1)", body["days_logged"] == 1)
    check("87. latest_weight_kg = 72.00", str(body["latest_weight_kg"]) == "72.00")


# ─────────────────────────────────────────────────────────────────────────────
# 13. 30-DAY REPORT
# ─────────────────────────────────────────────────────────────────────────────

def test_30_day_report():
    print("\n-- 30-DAY REPORT --")
    end = d(0)  # Use start of test range as end — no data before our BASE
    r = client.get(f"/api/analytics/report?days=30&end_date={end}")
    check("88. 30-day report returns 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    check("89. period.days = 30", data["period"]["days"] == 30)
    check("90. Report has all required keys", all(
        k in data for k in ["period", "body", "nutrition", "training", "strength",
                             "recovery", "activity", "hydration", "adherence",
                             "weekly", "observations", "data_limitations"]
    ))


# ─────────────────────────────────────────────────────────────────────────────
# 14. OBSERVATIONS PRESENT WHEN DATA EXISTS
# ─────────────────────────────────────────────────────────────────────────────

def test_observations():
    print("\n-- OBSERVATIONS --")
    # Use d(50) to d(54) range which has recovery data from test_recovery_analytics
    end = d(54)
    r = client.get(f"/api/analytics/report?days=5&end_date={end}")
    check("91. Report 200 for observation test", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    obs = data["observations"]
    check("92. observations is a list", isinstance(obs, list))
    if obs:
        o = obs[0]
        check("93. obs has category", "category" in o)
        check("94. obs has title", "title" in o)
        check("95. obs has description", "description" in o)
        check("96. obs has severity", "severity" in o)
        check("97. severity is valid", o["severity"] in ("info", "warning", "positive"))


# ─────────────────────────────────────────────────────────────────────────────
# 15. DATE BOUNDARY — start_date = end_date (single day)
# ─────────────────────────────────────────────────────────────────────────────

def test_single_day_boundary():
    print("\n-- SINGLE DAY (days=1) --")
    r = client.get(f"/api/analytics/report?days=1&end_date={d(40)}")
    check("98. days=1 report returns 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    data = r.json()
    check("99. period.days = 1", data["period"]["days"] == 1)
    check("100. start = end when days=1", data["period"]["start_date"] == data["period"]["end_date"])


# ─────────────────────────────────────────────────────────────────────────────
# 16. 90-DAY REPORT (period param)
# ─────────────────────────────────────────────────────────────────────────────

def test_90_day_report():
    print("\n-- 90-DAY REPORT --")
    r = client.get(f"/api/analytics/report?days=90&end_date={d(0)}")
    check("101. 90-day report returns 200", r.status_code == 200, r.text)
    if r.status_code != 200:
        return
    check("102. period.days = 90", r.json()["period"]["days"] == 90)


# ─────────────────────────────────────────────────────────────────────────────
# MAIN
# ─────────────────────────────────────────────────────────────────────────────

def test_end_date_required():
    print("\n-- END_DATE REQUIRED TEST --")
    r = client.get("/api/analytics/report?days=7")
    check("103. Missing end_date returns 422 Unprocessable Entity", r.status_code == 422, f"got {r.status_code}")

def main():
    print("=" * 60)
    print("PHASE 9 — ANALYTICS API TESTS")
    print("=" * 60)

    cleanup()

    test_empty_database()
    test_weight_analytics()
    test_canonical_weight()
    test_nutrition_analytics()
    test_water_multiple_per_day()
    test_training_volume()
    test_pr_in_period()
    test_recovery_analytics()
    test_activity_analytics()
    test_adherence()
    test_weekly_aggregation()
    test_future_records_excluded()
    test_30_day_report()
    test_observations()
    test_single_day_boundary()
    test_90_day_report()
    test_end_date_required()

    cleanup()

    print("\n" + "=" * 60)
    print(f"RESULT: {PASS} passed, {FAIL} failed")
    if FAILURES:
        print("\nFAILURES:")
        for f in FAILURES:
            print(f)
    print("=" * 60)

    return FAIL == 0


if __name__ == "__main__":
    import sys
    ok = main()
    sys.exit(0 if ok else 1)
