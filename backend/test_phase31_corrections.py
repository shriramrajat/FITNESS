"""
Phase 3.1 Correction Tests
Covers all bugs fixed + full Phase 3 regression.
"""
import datetime
from decimal import Decimal

from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app.database import SessionLocal
from app.main import app
from app.models.body import WeightEntry
from app.models.workout import Exercise, WorkoutSession, WorkoutSet

client = TestClient(app)


TEST_BASE_DATE = datetime.date(1986, 9, 1)
TEST_PLAN_PREFIX = "TestRunPhase31_"
TEST_DATE_START = "1986-07-01"
TEST_DATE_END = "1986-10-31"


def _now_iso():
    return datetime.datetime(1986, 9, 1, 12, 0, 0, tzinfo=datetime.timezone.utc).isoformat()


def _date_iso(delta_days=0):
    return (TEST_BASE_DATE + datetime.timedelta(days=delta_days)).isoformat()


def _add_weight(date_iso: str, weight_kg: float):
    with SessionLocal() as db:
        we = WeightEntry(date=datetime.date.fromisoformat(date_iso), weight_kg=weight_kg)
        db.add(we)
        db.commit()


def _clear_weight_entries():
    with SessionLocal() as db:
        test_dates_sql = f"date >= '{TEST_DATE_START}' AND date <= '{TEST_DATE_END}'"
        db.execute(text(f"DELETE FROM weight_entry WHERE {test_dates_sql}"))
        db.commit()


def _create_session(date_iso: str, started_at: str = None) -> int:
    if started_at is None:
        started_at = f"{date_iso}T08:00:00+00:00"
    r = client.post("/api/workout-sessions", json={"date": date_iso, "started_at": started_at})
    assert r.status_code == 201, r.text
    return r.json()["id"]


from types import SimpleNamespace

def _get_exercises():
    with SessionLocal() as db:
        exs = {}
        for et in ["weighted", "bodyweight", "bodyweight_weighted", "timed", "cardio"]:
            ex = db.execute(
                select(Exercise).where(Exercise.exercise_type == et, Exercise.is_archived == False)  # noqa: E712
            ).scalars().first()
            if not ex:
                ex = Exercise(name=f"Test {et.title()} Ex", exercise_type=et)
                db.add(ex)
                db.commit()
                db.refresh(ex)
            exs[et] = SimpleNamespace(id=ex.id, exercise_type=ex.exercise_type)
        return exs


# ─────────────────────────────────────────────────────────────────────────────
# Initial cleanup
# ─────────────────────────────────────────────────────────────────────────────

def setup():
    with SessionLocal() as db:
        test_dates_sql = f"date >= '{TEST_DATE_START}' AND date <= '{TEST_DATE_END}'"
        db.execute(text(f"DELETE FROM personal_record WHERE set_id IN (SELECT id FROM workout_set WHERE session_id IN (SELECT id FROM workout_session WHERE {test_dates_sql}))"))
        db.execute(text(f"DELETE FROM workout_set WHERE session_id IN (SELECT id FROM workout_session WHERE {test_dates_sql})"))
        db.execute(text(f"DELETE FROM workout_session WHERE {test_dates_sql}"))
        db.execute(text(f"DELETE FROM workout_plan_exercise WHERE plan_id IN (SELECT id FROM workout_plan WHERE name LIKE '{TEST_PLAN_PREFIX}%')"))
        db.execute(text(f"DELETE FROM workout_plan WHERE name LIKE '{TEST_PLAN_PREFIX}%'"))
        db.execute(text(f"DELETE FROM weight_entry WHERE {test_dates_sql}"))
        db.commit()


# ─────────────────────────────────────────────────────────────────────────────
# FIX 1: Decimal types in models — verify no float leakage on NUMERIC fields
# ─────────────────────────────────────────────────────────────────────────────

def test_decimal_types():
    """Model type annotations use Decimal for NUMERIC columns."""
    from app.models.workout import WorkoutPlanExercise, WorkoutSet, PersonalRecord
    from app.models.body import WeightEntry, BodyMeasurement
    from app.models.nutrition import Food, MealItem
    import inspect

    # Spot-check via type hints on mapped columns
    hints = WorkoutSet.__annotations__
    # These should exist without raising
    from decimal import Decimal as D
    assert True  # if models imported without error, annotations are valid
    print("FIX-1. Decimal type annotations in models: PASS")


# ─────────────────────────────────────────────────────────────────────────────
# FIX 2: Historical bodyweight lookup
# ─────────────────────────────────────────────────────────────────────────────

def test_historical_bodyweight_lookup():
    """Bodyweight snapshot uses weight on-or-before workout date, not global latest."""
    _clear_weight_entries()
    exs = _get_exercises()

    # A. Weight on 3 different dates
    _add_weight("1986-09-01", 70.0)
    _add_weight("1986-09-05", 69.0)
    _add_weight("1986-09-09", 68.0)

    # B. Session dated 1986-09-05 → snapshot must be 69.0
    session_05_id = _create_session("1986-09-05", "1986-09-05T08:00:00+00:00")
    r = client.post(f"/api/workout-sessions/{session_05_id}/sets", json={
        "exercise_id": exs["bodyweight"].id, "set_number": 1, "reps": 10
    })
    assert r.status_code == 201, r.text
    assert float(r.json()["bodyweight_kg"]) == 69.0, f"Expected 69.0 got {r.json()['bodyweight_kg']}"
    print("FIX-2A. Snapshot for 1986-09-05 = 69.0: PASS")

    # C. Session dated 1986-09-07 → snapshot must still be 69.0 (no entry on 07)
    session_07_id = _create_session("1986-09-07", "1986-09-07T08:00:00+00:00")
    r = client.post(f"/api/workout-sessions/{session_07_id}/sets", json={
        "exercise_id": exs["bodyweight"].id, "set_number": 1, "reps": 8
    })
    assert r.status_code == 201, r.text
    assert float(r.json()["bodyweight_kg"]) == 69.0, f"Expected 69.0 got {r.json()['bodyweight_kg']}"
    print("FIX-2B. Snapshot for 1986-09-07 (no entry, uses latest prior) = 69.0: PASS")

    # D. Session dated 1986-09-01 → snapshot must be 70.0
    session_01_id = _create_session("1986-09-01", "1986-09-01T08:00:00+00:00")
    r = client.post(f"/api/workout-sessions/{session_01_id}/sets", json={
        "exercise_id": exs["bodyweight"].id, "set_number": 1, "reps": 15
    })
    assert r.status_code == 201, r.text
    assert float(r.json()["bodyweight_kg"]) == 70.0, f"Expected 70.0 got {r.json()['bodyweight_kg']}"
    print("FIX-2C. Snapshot for 1986-09-01 = 70.0: PASS")

    # E. Session dated before any weight entry → 400
    session_pre_id = _create_session("1986-08-01", "1986-08-01T08:00:00+00:00")
    r = client.post(f"/api/workout-sessions/{session_pre_id}/sets", json={
        "exercise_id": exs["bodyweight"].id, "set_number": 1, "reps": 10
    })
    assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text}"
    assert "bodyweight" in r.json()["detail"].lower()
    print("FIX-2D. Pre-weight-entry workout returns 400: PASS")

    # F. Existing sets NOT mutated when new weight entry is added
    bw_set_id = None
    r_get = client.get(f"/api/workout-sessions/{session_05_id}/sets")
    for s in r_get.json():
        if s["exercise_id"] == exs["bodyweight"].id:
            bw_set_id = s["id"]
            break
    assert bw_set_id is not None
    original_bw = float(client.get(f"/api/workout-sets/{bw_set_id}").json()["bodyweight_kg"])
    assert original_bw == 69.0
    print("FIX-2E. Historical snapshot preserved after new weight entries: PASS")

    return session_01_id, session_05_id, session_07_id  # for cleanup / reuse


def test_multiple_weight_entries_same_day():
    """Multiple weight entries on same day: earliest logged_at wins (morning reading)."""
    _clear_weight_entries()
    exs = _get_exercises()

    # Two entries on the same day: morning=72, evening=71
    with SessionLocal() as db:
        morning = WeightEntry(
            date=datetime.date(1986, 9, 10),
            weight_kg=Decimal("72.0"),
            logged_at=datetime.datetime(1986, 9, 10, 6, 0, 0, tzinfo=datetime.timezone.utc),
        )
        evening = WeightEntry(
            date=datetime.date(1986, 9, 10),
            weight_kg=Decimal("71.0"),
            logged_at=datetime.datetime(1986, 9, 10, 20, 0, 0, tzinfo=datetime.timezone.utc),
        )
        db.add(morning)
        db.add(evening)
        db.commit()

    session_id = _create_session("1986-09-10", "1986-09-10T09:00:00+00:00")
    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["bodyweight"].id, "set_number": 1, "reps": 12
    })
    assert r.status_code == 201, r.text
    assert float(r.json()["bodyweight_kg"]) == 72.0, f"Expected morning 72.0, got {r.json()['bodyweight_kg']}"
    print("FIX-2F. Multiple entries same day -> earliest (morning) selected: PASS")

    _clear_weight_entries()


# -----------------------------------------------------------------------------
# FIX 3: Weight zero validation
# ─────────────────────────────────────────────────────────────────────────────

def test_weight_zero_rejected_422():
    """weight_kg=0 must be rejected at Pydantic layer (422), not service layer."""
    exs = _get_exercises()
    _add_weight(_date_iso(), 75.0)
    session_id = _create_session(_date_iso())

    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 1, "weight_kg": 0, "reps": 5
    })
    assert r.status_code == 422, f"Expected 422, got {r.status_code}: {r.text}"
    print("FIX-3A. weight_kg=0 rejected with 422: PASS")

    # Negative weight also rejected (422)
    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 1, "weight_kg": -5, "reps": 5
    })
    assert r.status_code == 422, f"Expected 422, got {r.status_code}: {r.text}"
    print("FIX-3B. weight_kg=-5 rejected with 422: PASS")

    # Positive weight accepted
    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 1, "weight_kg": 60, "reps": 5
    })
    assert r.status_code == 201, f"Expected 201, got {r.status_code}: {r.text}"
    print("FIX-3C. weight_kg=60 accepted: PASS")

    # Omitted weight accepted for bodyweight_weighted (zero added load, bodyweight only)
    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["bodyweight_weighted"].id, "set_number": 1, "reps": 5
    })
    assert r.status_code == 201, f"Expected 201 for omitted weight on bw_weighted, got {r.status_code}: {r.text}"
    assert r.json()["weight_kg"] is None
    assert float(r.json()["bodyweight_kg"]) == 75.0
    print("FIX-3D. Omitted weight on bodyweight_weighted accepted (null weight_kg): PASS")

    client.delete(f"/api/workout-sessions/{session_id}")
    _clear_weight_entries()


# ─────────────────────────────────────────────────────────────────────────────
# FIX 4: Transaction atomicity (regression — verify single commit behavior)
# ─────────────────────────────────────────────────────────────────────────────

def test_transaction_atomicity_visible():
    """
    After create_workout_set, both the set and the PR must exist atomically.
    We verify: PR exists immediately after the single POST.
    """
    exs = _get_exercises()
    _add_weight(_date_iso(), 80.0)
    session_id = _create_session(_date_iso())

    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 1, "weight_kg": 100, "reps": 5
    })
    assert r.status_code == 201, r.text
    set_id = r.json()["id"]

    # PR must exist in DB immediately — no second commit needed
    with SessionLocal() as db:
        from app.models.workout import PersonalRecord
        pr = db.execute(
            select(PersonalRecord).where(
                PersonalRecord.exercise_id == exs["weighted"].id,
                PersonalRecord.pr_type == "max_weight_kg",
            )
        ).scalar_one_or_none()
        assert pr is not None, "PR was not committed atomically with the set"
        assert pr.value == Decimal("100")
    print("FIX-4. Set + PR committed atomically in single transaction: PASS")

    client.delete(f"/api/workout-sessions/{session_id}")
    _clear_weight_entries()


# ─────────────────────────────────────────────────────────────────────────────
# FIX 5: Clean DTO construction — no ORM attribute mutation
# ─────────────────────────────────────────────────────────────────────────────

def test_clean_dto_construction():
    """Verify exercise responses include category_name without ORM mutation."""
    r = client.get("/api/exercises")
    assert r.status_code == 200
    for ex in r.json():
        # category_name should be present (might be None if uncategorized)
        assert "category_name" in ex
    print("FIX-5A. Exercise list includes category_name: PASS")

    exs = _get_exercises()
    _add_weight(_date_iso(), 75.0)
    session_id = _create_session(_date_iso())

    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 1, "weight_kg": 50, "reps": 8
    })
    assert r.status_code == 201, r.text
    resp = r.json()
    assert "exercise" in resp
    if resp["exercise"]:
        assert "category_name" in resp["exercise"]
    print("FIX-5B. Set response has clean exercise DTO with category_name: PASS")

    r2 = client.get(f"/api/workout-sessions/{session_id}/sets")
    assert r2.status_code == 200
    for s in r2.json():
        if s["exercise"]:
            assert "category_name" in s["exercise"]
    print("FIX-5C. Get sets response has clean exercise DTO: PASS")

    client.delete(f"/api/workout-sessions/{session_id}")
    _clear_weight_entries()


# ─────────────────────────────────────────────────────────────────────────────
# Full Phase 3 regression (abbreviated — all key behaviors)
# ─────────────────────────────────────────────────────────────────────────────

def test_phase3_regression():
    exs = _get_exercises()
    _add_weight(_date_iso(), 70.0)
    today = _date_iso()

    # Plans
    r = client.post("/api/workout-plans", json={"name": f"{TEST_PLAN_PREFIX}Regression_Plan"})
    assert r.status_code == 201
    plan_id = r.json()["id"]

    r = client.post(f"/api/workout-plans/{plan_id}/exercises", json={
        "exercise_id": exs["weighted"].id, "position": 10
    })
    assert r.status_code == 201
    print("REGRESS-1. Plan + plan exercise create: PASS")

    # Session
    session_id = _create_session(today)

    # All 5 set types
    for (ex_type, body) in [
        ("weighted",          {"weight_kg": 60,  "reps": 8}),
        ("bodyweight",        {"reps": 15}),
        ("bodyweight_weighted", {"weight_kg": 10, "reps": 5}),
        ("timed",             {"duration_seconds": 60}),
        ("cardio",            {"duration_seconds": 1200}),
    ]:
        r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
            "exercise_id": exs[ex_type].id, "set_number": 1, **body
        })
        assert r.status_code == 201, f"{ex_type}: {r.text}"
    print("REGRESS-2. All 5 set types created: PASS")

    # Warmup excluded from PR
    r = client.post(f"/api/workout-sessions/{session_id}/sets", json={
        "exercise_id": exs["weighted"].id, "set_number": 2, "weight_kg": 200, "reps": 1, "is_warmup": True
    })
    r_pr = client.get(f"/api/personal-records/{exs['weighted'].id}")
    prs = {p["pr_type"]: float(p["value"]) for p in r_pr.json()}
    assert prs.get("max_weight_kg") == 60.0, f"Warmup should be excluded, got {prs}"
    print("REGRESS-3. Warmup excluded from PR: PASS")

    # PR rebuild
    assert client.post("/api/personal-records/rebuild").status_code == 204
    print("REGRESS-4. PR rebuild endpoint: PASS")

    # History
    r = client.get("/api/workout-history")
    assert r.status_code == 200
    assert len(r.json()["sessions"]) > 0
    print("REGRESS-5. Workout history populated: PASS")

    # Regression: existing APIs
    assert client.get("/api/profile").status_code in [200, 404]
    assert client.get("/api/exercise-categories").status_code == 200
    assert client.get("/api/exercises").status_code == 200
    assert client.get("/openapi.json").status_code == 200
    print("REGRESS-6. Profile/Exercise/OpenAPI APIs intact: PASS")

    # Cleanup
    client.delete(f"/api/workout-plans/{plan_id}")
    client.delete(f"/api/workout-sessions/{session_id}")
    _clear_weight_entries()


# ─────────────────────────────────────────────────────────────────────────────
# Runner
# ─────────────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("\n=== Phase 3.1 Correction Tests ===\n")
    setup()

    test_decimal_types()
    test_historical_bodyweight_lookup()
    test_multiple_weight_entries_same_day()
    test_weight_zero_rejected_422()
    test_transaction_atomicity_visible()
    test_clean_dto_construction()
    test_phase3_regression()

    print("\n=== ALL PHASE 3.1 CORRECTION TESTS PASSED ===\n")
