"""
Analytics service for Phase 9.

Deterministic analytics engine that derives all metrics from existing source-of-truth tables.
No data is fabricated; missing domains are explicitly identified.

Volume formula:
    weighted:            weight_kg * reps
    bodyweight_weighted: (bodyweight_kg + weight_kg) * reps
    bodyweight:          bodyweight_kg * reps  (if snapshot present)
    timed / cardio:      no volume, accumulate duration_seconds instead

Warmup sets are excluded from volume (matching PR semantics).
"""
import datetime
from collections import defaultdict
from decimal import Decimal, ROUND_HALF_UP
from typing import Dict, List, Optional, Tuple

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models.activity import ActivityLog, WaterLog
from app.models.body import BodyMeasurement, WeightEntry
from app.models.nutrition import Meal, MealItem
from app.models.profile import Profile
from app.models.recovery import RecoveryLog
from app.models.workout import Exercise, PersonalRecord, WorkoutPlan, WorkoutSession, WorkoutSet
from app.schemas.analytics import (
    ActivityAnalytics,
    AdherenceAnalytics,
    AnalyticsPeriod,
    AnalyticsReport,
    BodyAnalytics,
    HydrationAnalytics,
    NutritionAnalytics,
    Observation,
    ExerciseProgression,
    PRRecord,
    RecoveryAnalytics,
    StrengthAnalytics,
    TrainingAnalytics,
    WeekSummary,
)

_TWO = Decimal("0.01")
_ONE = Decimal("0.1")


def _q2(v: Decimal) -> Decimal:
    return v.quantize(_TWO, rounding=ROUND_HALF_UP)


def _q1(v: Decimal) -> Decimal:
    return v.quantize(_ONE, rounding=ROUND_HALF_UP)


def _pct(numerator: int, denominator: int) -> Optional[Decimal]:
    if denominator <= 0:
        return None
    return _q1(Decimal(numerator) / Decimal(denominator) * Decimal("100"))


# ─────────────────────────────────────────────────────────────────────────────
# Body Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _body_analytics(db: Session, start_date: datetime.date, end_date: datetime.date, profile: Optional[Profile]) -> BodyAnalytics:
    """Canonical daily weights: latest log entry per calendar date, chronological."""
    stmt = (
        select(WeightEntry)
        .where(WeightEntry.date >= start_date, WeightEntry.date <= end_date)
        .order_by(WeightEntry.date.asc(), WeightEntry.logged_at.asc())
    )
    all_entries = db.execute(stmt).scalars().all()

    # Canonical: earliest log entry per calendar date (morning weigh-in convention).
    # After ordering by date ASC, logged_at ASC, we keep the first per date.
    canonical: Dict[datetime.date, Decimal] = {}
    for e in all_entries:
        d = e.date if isinstance(e.date, datetime.date) else e.date.date()
        if d not in canonical:
            canonical[d] = e.weight_kg

    if not canonical:
        return BodyAnalytics(days_logged=0)

    dates_sorted = sorted(canonical)
    first_w = canonical[dates_sorted[0]]
    latest_w = canonical[dates_sorted[-1]]
    values = list(canonical.values())
    avg_w = sum(values) / len(values)
    change = latest_w - first_w
    change_pct = (change / first_w * Decimal("100")) if first_w > 0 else Decimal("0")

    # Trend: compare first-half avg vs second-half avg if >= 3 data points
    trend = None
    if len(dates_sorted) >= 3:
        mid = len(dates_sorted) // 2
        first_half_avg = sum(canonical[d] for d in dates_sorted[:mid]) / mid
        second_half_avg = sum(canonical[d] for d in dates_sorted[mid:]) / (len(dates_sorted) - mid)
        diff = second_half_avg - first_half_avg
        if abs(diff) < Decimal("0.2"):
            trend = "stable"
        elif diff < 0:
            trend = "down"
        else:
            trend = "up"
    elif len(dates_sorted) >= 2:
        diff = latest_w - first_w
        if abs(diff) < Decimal("0.2"):
            trend = "stable"
        elif diff < 0:
            trend = "down"
        else:
            trend = "up"
    else:
        trend = "insufficient_data"

    # BMI: use latest weight + profile height
    bmi = None
    if profile and profile.height_cm:
        height_m = Decimal(str(profile.height_cm)) / Decimal("100")
        if height_m > 0:
            bmi = _q1(latest_w / (height_m * height_m))

    # Body measurements (first and latest record in period)
    meas_records = db.execute(
        select(BodyMeasurement)
        .where(BodyMeasurement.date >= start_date, BodyMeasurement.date <= end_date)
        .order_by(BodyMeasurement.date.asc())
    ).scalars().all()

    fields_map = {
        "waist": "waist_cm",
        "chest": "chest_cm",
        "hips": "hips_cm",
        "left_arm": "left_arm_cm",
        "neck": "neck_cm",
    }

    meas_kwargs: dict = {}
    if meas_records:
        first_m = meas_records[0]
        latest_m = meas_records[-1]
        for key, col in fields_map.items():
            fv = getattr(first_m, col)
            lv = getattr(latest_m, col)
            if fv is not None:
                meas_kwargs[f"{key}_first_cm"] = fv
            if lv is not None:
                meas_kwargs[f"{key}_latest_cm"] = lv
            if fv is not None and lv is not None and first_m.id != latest_m.id:
                meas_kwargs[f"{key}_change_cm"] = _q2(lv - fv)

    return BodyAnalytics(
        first_weight_kg=_q2(first_w),
        latest_weight_kg=_q2(latest_w),
        change_kg=_q2(change),
        change_percent=_q1(change_pct),
        average_weight_kg=_q2(avg_w),
        min_weight_kg=_q2(min(values)),
        max_weight_kg=_q2(max(values)),
        trend_direction=trend,
        bmi=bmi,
        days_logged=len(canonical),
        **meas_kwargs,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Nutrition Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _nutrition_analytics(db: Session, start_date: datetime.date, end_date: datetime.date, profile: Optional[Profile]) -> NutritionAnalytics:
    """
    Aggregate nutrition from meal_item snapshots per day.
    Uses stored snapshots — never recalculates from current food definitions.
    """
    # One row per (date, meal_id) — sum snapshot macros per day
    rows = db.execute(
        select(
            Meal.date,
            func.sum(MealItem.snapshot_calories).label("cal"),
            func.sum(MealItem.snapshot_protein_g).label("protein"),
            func.sum(MealItem.snapshot_carbs_g).label("carbs"),
            func.sum(MealItem.snapshot_fat_g).label("fat"),
            func.sum(MealItem.snapshot_fiber_g).label("fiber"),
        )
        .join(MealItem, MealItem.meal_id == Meal.id)
        .where(Meal.date >= start_date, Meal.date <= end_date)
        .group_by(Meal.date)
    ).all()

    if not rows:
        tgt_cal = profile.daily_calorie_target if profile else None
        tgt_prot = profile.daily_protein_target_g if profile else None
        return NutritionAnalytics(
            target_calories=tgt_cal,
            target_protein_g=tgt_prot,
        )

    daily_cals = [Decimal(str(r.cal or 0)) for r in rows]
    daily_protein = [Decimal(str(r.protein or 0)) for r in rows]
    daily_carbs = [Decimal(str(r.carbs or 0)) for r in rows]
    daily_fat = [Decimal(str(r.fat or 0)) for r in rows]
    daily_fiber_rows = [r.fiber for r in rows]

    n = len(rows)
    avg_cal = sum(daily_cals) / n
    avg_prot = sum(daily_protein) / n
    avg_carbs = sum(daily_carbs) / n
    avg_fat = sum(daily_fat) / n

    tgt_cal = profile.daily_calorie_target if profile else None
    tgt_prot = profile.daily_protein_target_g if profile else None

    protein_hit = 0
    if tgt_prot:
        protein_hit = sum(1 for p in daily_protein if p >= Decimal(str(tgt_prot)))

    avg_gap = (Decimal(str(tgt_prot)) - avg_prot) if tgt_prot else None

    fiber_vals = [Decimal(str(f)) for f in daily_fiber_rows if f is not None]
    avg_fiber = (sum(fiber_vals) / len(fiber_vals)) if fiber_vals else None

    return NutritionAnalytics(
        days_logged=n,
        avg_calories=_q2(avg_cal),
        target_calories=tgt_cal,
        highest_calorie_day=_q2(max(daily_cals)),
        lowest_calorie_day=_q2(min(daily_cals)),
        avg_protein_g=_q2(avg_prot),
        target_protein_g=tgt_prot,
        avg_protein_gap_g=_q2(avg_gap) if avg_gap is not None else None,
        protein_target_hit_days=protein_hit,
        protein_target_hit_pct=_pct(protein_hit, n),
        avg_carbs_g=_q2(avg_carbs),
        avg_fat_g=_q2(avg_fat),
        avg_fiber_g=_q2(avg_fiber) if avg_fiber is not None else None,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Training Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _training_analytics(
    db: Session, start_date: datetime.date, end_date: datetime.date, period_days: int, profile: Optional[Profile]
) -> Tuple[TrainingAnalytics, List[ExerciseProgression]]:
    """
    Volume:
        weighted:            weight_kg * reps
        bodyweight_weighted: (bodyweight_kg + weight_kg) * reps
        bodyweight:          bodyweight_kg * reps  (only if snapshot present)
        timed / cardio:      no volume — accumulate duration_seconds
    Warmup sets excluded from volume.
    """
    # Get completed sessions in period along with plan name
    session_rows = db.execute(
        select(WorkoutSession, WorkoutPlan.name.label("plan_name"))
        .outerjoin(WorkoutPlan, WorkoutSession.plan_id == WorkoutPlan.id)
        .where(
            WorkoutSession.date >= start_date,
            WorkoutSession.date <= end_date,
            WorkoutSession.ended_at.is_not(None),
        )
    ).all()

    tgt_per_week = profile.training_days_per_week if profile else None
    tgt_total = None
    consistency_pct = None
    if tgt_per_week:
        weeks_num = float(period_days) / 7.0
        tgt_total = max(1, int(round(weeks_num * tgt_per_week)))

    if not session_rows:
        if tgt_total:
            consistency_pct = Decimal("0.0")
        return TrainingAnalytics(
            target_sessions_per_week=tgt_per_week,
            target_sessions_total=tgt_total,
            consistency_pct=consistency_pct,
        ), []

    sessions = [r[0] for r in session_rows]
    session_ids = [s.id for s in sessions]

    sessions_by_plan: Dict[str, int] = defaultdict(int)
    sessions_by_week: Dict[str, int] = defaultdict(int)

    for s, p_name in session_rows:
        p_key = p_name if p_name else (s.name if s.name else "Custom Session")
        sessions_by_plan[p_key] += 1

        s_date = s.date if isinstance(s.date, datetime.date) else s.date.date()
        mon = s_date - datetime.timedelta(days=s_date.weekday())
        sessions_by_week[mon.isoformat()] += 1

    if tgt_total:
        consistency_pct = _pct(len(sessions), tgt_total)

    # Get all sets for these sessions, with exercise type
    rows = db.execute(
        select(
            WorkoutSet.is_warmup,
            WorkoutSet.weight_kg,
            WorkoutSet.bodyweight_kg,
            WorkoutSet.reps,
            WorkoutSet.duration_seconds,
            WorkoutSet.exercise_id,
            Exercise.exercise_type,
        )
        .join(Exercise, WorkoutSet.exercise_id == Exercise.id)
        .where(WorkoutSet.session_id.in_(session_ids))
    ).all()

    total_sets = 0
    total_reps = 0
    total_volume = Decimal("0")
    total_duration = 0
    exercise_ids = set()
    has_any_volume = False

    for r in rows:
        total_sets += 1
        ex_type = r.exercise_type
        exercise_ids.add(r.exercise_id)

        if r.reps:
            total_reps += r.reps

        if r.duration_seconds:
            total_duration += r.duration_seconds

        # Volume — only for non-warmup sets
        if not r.is_warmup:
            w_kg = Decimal(str(r.weight_kg)) if r.weight_kg is not None else None
            bw_kg = Decimal(str(r.bodyweight_kg)) if r.bodyweight_kg is not None else None
            reps = r.reps or 0

            if ex_type == "weighted" and w_kg and reps:
                total_volume += w_kg * reps
                has_any_volume = True
            elif ex_type == "bodyweight_weighted" and bw_kg and reps:
                added = w_kg if w_kg else Decimal("0")
                total_volume += (bw_kg + added) * reps
                has_any_volume = True
            elif ex_type == "bodyweight" and bw_kg and reps:
                total_volume += bw_kg * reps
                has_any_volume = True

    weeks = max(Decimal(str(period_days)) / Decimal("7"), Decimal("1"))
    avg_per_week = _q1(Decimal(len(sessions)) / weeks)

    # Compute exercise progressions across the period
    exercise_progressions: List[ExerciseProgression] = []
    for ex_id in exercise_ids:
        ex_sets = db.execute(
            select(
                WorkoutSession.date.label("sess_date"),
                WorkoutSet.weight_kg,
                WorkoutSet.bodyweight_kg,
                WorkoutSet.reps,
                WorkoutSet.duration_seconds,
                Exercise.name.label("ex_name"),
                Exercise.exercise_type.label("ex_type"),
            )
            .join(WorkoutSession, WorkoutSet.session_id == WorkoutSession.id)
            .join(Exercise, WorkoutSet.exercise_id == Exercise.id)
            .where(
                WorkoutSet.session_id.in_(session_ids),
                WorkoutSet.exercise_id == ex_id,
                WorkoutSet.is_warmup == False,
            )
            .order_by(WorkoutSession.date.asc(), WorkoutSet.id.asc())
        ).all()

        if not ex_sets:
            continue

        ex_name = ex_sets[0].ex_name
        ex_type = ex_sets[0].ex_type

        by_date = defaultdict(list)
        best_weight = None

        for r_item in ex_sets:
            d_val = r_item.sess_date if isinstance(r_item.sess_date, datetime.date) else r_item.sess_date.date()
            w_dec = Decimal(str(r_item.weight_kg)) if r_item.weight_kg is not None else None
            bw_dec = Decimal(str(r_item.bodyweight_kg)) if r_item.bodyweight_kg is not None else None

            if w_dec is not None:
                if best_weight is None or w_dec > best_weight:
                    best_weight = w_dec

            by_date[d_val].append((w_dec, bw_dec, r_item.reps, r_item.duration_seconds))

        sorted_dates = sorted(by_date.keys())

        def get_top_set(sets_list, e_type):
            if e_type in ("weighted", "bodyweight_weighted"):
                return max(sets_list, key=lambda s: (s[0] or Decimal("0"), s[2] or 0))
            elif e_type == "bodyweight":
                return max(sets_list, key=lambda s: (s[2] or 0, s[1] or Decimal("0")))
            else:
                return max(sets_list, key=lambda s: (s[3] or 0, s[2] or 0))

        first_date = sorted_dates[0]
        last_date = sorted_dates[-1]

        first_top = get_top_set(by_date[first_date], ex_type)
        last_top = get_top_set(by_date[last_date], ex_type)

        weight_change = None
        if ex_type in ("weighted", "bodyweight_weighted") and first_top[0] is not None and last_top[0] is not None:
            weight_change = _q2(last_top[0] - first_top[0])

        reps_change = None
        if first_top[2] is not None and last_top[2] is not None:
            reps_change = last_top[2] - first_top[2]

        exercise_progressions.append(
            ExerciseProgression(
                exercise_id=ex_id,
                exercise_name=ex_name,
                exercise_type=ex_type,
                first_session_date=first_date,
                first_top_weight_kg=_q2(first_top[0]) if first_top[0] is not None else None,
                first_top_reps=first_top[2],
                last_session_date=last_date,
                last_top_weight_kg=_q2(last_top[0]) if last_top[0] is not None else None,
                last_top_reps=last_top[2],
                weight_change_kg=weight_change,
                reps_change=reps_change,
                best_weight_kg=_q2(best_weight) if best_weight is not None else None,
                sessions_count=len(sorted_dates),
            )
        )

    exercise_progressions.sort(key=lambda x: x.sessions_count, reverse=True)

    ta = TrainingAnalytics(
        total_sessions=len(sessions),
        avg_sessions_per_week=avg_per_week,
        target_sessions_per_week=tgt_per_week,
        target_sessions_total=tgt_total,
        consistency_pct=consistency_pct,
        total_sets=total_sets,
        total_reps=total_reps,
        total_volume_kg=_q2(total_volume) if has_any_volume else None,
        total_duration_seconds=total_duration,
        unique_exercises=len(exercise_ids),
        sessions_by_plan=dict(sessions_by_plan),
        sessions_by_week=dict(sessions_by_week),
        exercise_progressions=exercise_progressions,
    )
    return ta, exercise_progressions


# ─────────────────────────────────────────────────────────────────────────────
# Strength Analytics (PRs)
# ─────────────────────────────────────────────────────────────────────────────

def _strength_analytics(
    db: Session, start_date: datetime.date, end_date: datetime.date, exercise_progressions: List[ExerciseProgression]
) -> StrengthAnalytics:
    rows = db.execute(
        select(PersonalRecord, Exercise.name)
        .join(Exercise, PersonalRecord.exercise_id == Exercise.id)
        .where(PersonalRecord.achieved_on >= start_date, PersonalRecord.achieved_on <= end_date)
        .order_by(PersonalRecord.achieved_on.desc())
    ).all()

    prs = []
    for pr, ex_name in rows:
        achieved = pr.achieved_on if isinstance(pr.achieved_on, datetime.date) else pr.achieved_on.date()
        prs.append(PRRecord(
            exercise_name=ex_name,
            pr_type=pr.pr_type,
            value=_q2(Decimal(str(pr.value))),
            achieved_on=achieved,
        ))

    top_lifts = [ep for ep in exercise_progressions if ep.best_weight_kg is not None]
    top_lifts.sort(key=lambda x: x.best_weight_kg or Decimal("0"), reverse=True)

    return StrengthAnalytics(
        prs_in_period=prs,
        total_prs_in_period=len(prs),
        top_lifts=top_lifts,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Recovery Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _recovery_analytics(db: Session, start_date: datetime.date, end_date: datetime.date) -> RecoveryAnalytics:
    records = db.execute(
        select(RecoveryLog)
        .where(RecoveryLog.date >= start_date, RecoveryLog.date <= end_date)
    ).scalars().all()

    if not records:
        return RecoveryAnalytics(days_logged=0)

    n = len(records)

    def _avg_field(field: str) -> Optional[Decimal]:
        vals = [getattr(r, field) for r in records if getattr(r, field) is not None]
        if not vals:
            return None
        return _q1(Decimal(sum(vals)) / Decimal(len(vals)))

    return RecoveryAnalytics(
        days_logged=n,
        avg_sleep_minutes=_avg_field("sleep_duration_minutes"),
        avg_sleep_quality=_avg_field("sleep_quality"),
        avg_energy=_avg_field("energy_score"),
        avg_soreness=_avg_field("soreness_score"),
        avg_stress=_avg_field("stress_score"),
        avg_mood=_avg_field("mood_score"),
    )


# ─────────────────────────────────────────────────────────────────────────────
# Activity Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _activity_analytics(db: Session, start_date: datetime.date, end_date: datetime.date) -> ActivityAnalytics:
    records = db.execute(
        select(ActivityLog)
        .where(ActivityLog.date >= start_date, ActivityLog.date <= end_date)
    ).scalars().all()

    if not records:
        return ActivityAnalytics(days_logged=0)

    n = len(records)
    steps_vals = [r.steps for r in records if r.steps is not None]
    minutes_vals = [r.active_minutes for r in records if r.active_minutes is not None]

    total_steps = sum(steps_vals)
    total_minutes = sum(minutes_vals)
    avg_steps = (_q1(Decimal(total_steps) / Decimal(len(steps_vals)))) if steps_vals else None
    avg_minutes = (_q1(Decimal(total_minutes) / Decimal(len(minutes_vals)))) if minutes_vals else None

    return ActivityAnalytics(
        days_logged=n,
        total_steps=total_steps,
        avg_steps=avg_steps,
        total_active_minutes=total_minutes,
        avg_active_minutes=avg_minutes,
    )


# ─────────────────────────────────────────────────────────────────────────────
# Hydration Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _hydration_analytics(db: Session, start_date: datetime.date, end_date: datetime.date, profile: Optional[Profile]) -> HydrationAnalytics:
    """
    Multiple water log entries per day are summed per day.
    Days with zero logs are not counted as logged.
    """
    rows = db.execute(
        select(WaterLog.date, func.sum(WaterLog.amount_ml).label("total_ml"))
        .where(WaterLog.date >= start_date, WaterLog.date <= end_date)
        .group_by(WaterLog.date)
    ).all()

    if not rows:
        tgt = profile.daily_water_target_ml if profile else None
        return HydrationAnalytics(target_water_ml=tgt)

    daily_totals = [int(r.total_ml) for r in rows]
    n = len(daily_totals)
    avg_ml = _q1(Decimal(sum(daily_totals)) / Decimal(n))
    tgt = profile.daily_water_target_ml if profile else None

    target_hit = 0
    if tgt:
        target_hit = sum(1 for ml in daily_totals if ml >= tgt)

    return HydrationAnalytics(
        days_with_logs=n,
        avg_daily_water_ml=avg_ml,
        target_water_ml=tgt,
        target_hit_days=target_hit,
        target_hit_pct=_pct(target_hit, n) if tgt else None,
        highest_day_ml=max(daily_totals),
        lowest_day_ml=min(daily_totals),
    )


# ─────────────────────────────────────────────────────────────────────────────
# Adherence Analytics
# ─────────────────────────────────────────────────────────────────────────────

def _adherence_analytics(
    db: Session,
    start_date: datetime.date,
    end_date: datetime.date,
    total_days: int,
) -> AdherenceAnalytics:
    wk_days = db.execute(
        select(func.count(func.distinct(WorkoutSession.date)))
        .where(WorkoutSession.date >= start_date, WorkoutSession.date <= end_date)
        .where(WorkoutSession.ended_at.is_not(None))
    ).scalar() or 0

    nut_days = db.execute(
        select(func.count(func.distinct(Meal.date)))
        .where(Meal.date >= start_date, Meal.date <= end_date)
    ).scalar() or 0

    rec_days = db.execute(
        select(func.count(RecoveryLog.id))
        .where(RecoveryLog.date >= start_date, RecoveryLog.date <= end_date)
    ).scalar() or 0

    act_days = db.execute(
        select(func.count(ActivityLog.id))
        .where(ActivityLog.date >= start_date, ActivityLog.date <= end_date)
    ).scalar() or 0

    water_days = db.execute(
        select(func.count(func.distinct(WaterLog.date)))
        .where(WaterLog.date >= start_date, WaterLog.date <= end_date)
    ).scalar() or 0

    wt_days = db.execute(
        select(func.count(func.distinct(WeightEntry.date)))
        .where(WeightEntry.date >= start_date, WeightEntry.date <= end_date)
    ).scalar() or 0

    return AdherenceAnalytics(
        total_days=total_days,
        workout_days=wk_days,
        workout_pct=_pct(wk_days, total_days),
        nutrition_days=nut_days,
        nutrition_pct=_pct(nut_days, total_days),
        recovery_days=rec_days,
        recovery_pct=_pct(rec_days, total_days),
        activity_days=act_days,
        activity_pct=_pct(act_days, total_days),
        water_days=water_days,
        water_pct=_pct(water_days, total_days),
        weight_days=wt_days,
        weight_pct=_pct(wt_days, total_days),
    )


# ─────────────────────────────────────────────────────────────────────────────
# Weekly Aggregation
# ─────────────────────────────────────────────────────────────────────────────

def _weekly_summaries(
    db: Session,
    start_date: datetime.date,
    end_date: datetime.date,
) -> List[WeekSummary]:
    """
    Partition period into ISO calendar weeks (Monday start).
    Each week is bounded by [max(week_monday, start_date), min(week_sunday, end_date)].
    """
    weeks: List[Tuple[datetime.date, datetime.date]] = []
    # Walk forward week by week
    cursor = start_date
    while cursor <= end_date:
        # Monday of this week
        week_mon = cursor - datetime.timedelta(days=cursor.weekday())
        week_sun = week_mon + datetime.timedelta(days=6)
        w_start = max(week_mon, start_date)
        w_end = min(week_sun, end_date)
        weeks.append((w_start, w_end))
        cursor = week_sun + datetime.timedelta(days=1)

    result = []
    for w_start, w_end in weeks:
        # Weight avg
        wt_rows = db.execute(
            select(WeightEntry.date, WeightEntry.weight_kg)
            .where(WeightEntry.date >= w_start, WeightEntry.date <= w_end)
            .order_by(WeightEntry.date.asc(), WeightEntry.logged_at.asc())
        ).all()
        canonical_wt: Dict[datetime.date, Decimal] = {}
        for r in wt_rows:
            d = r.date if isinstance(r.date, datetime.date) else r.date.date()
            if d not in canonical_wt:
                canonical_wt[d] = Decimal(str(r.weight_kg))
        avg_wt = (_q2(sum(canonical_wt.values()) / len(canonical_wt))) if canonical_wt else None

        # Nutrition avg
        nut_rows = db.execute(
            select(
                Meal.date,
                func.sum(MealItem.snapshot_calories).label("cal"),
                func.sum(MealItem.snapshot_protein_g).label("protein"),
            )
            .join(MealItem, MealItem.meal_id == Meal.id)
            .where(Meal.date >= w_start, Meal.date <= w_end)
            .group_by(Meal.date)
        ).all()
        avg_cal = None
        avg_prot = None
        if nut_rows:
            avg_cal = _q2(sum(Decimal(str(r.cal or 0)) for r in nut_rows) / len(nut_rows))
            avg_prot = _q2(sum(Decimal(str(r.protein or 0)) for r in nut_rows) / len(nut_rows))

        # Workout count
        wk_count = db.execute(
            select(func.count(WorkoutSession.id))
            .where(
                WorkoutSession.date >= w_start,
                WorkoutSession.date <= w_end,
                WorkoutSession.ended_at.is_not(None),
            )
        ).scalar() or 0

        # Sleep avg
        sleep_rows = db.execute(
            select(RecoveryLog.sleep_duration_minutes)
            .where(
                RecoveryLog.date >= w_start,
                RecoveryLog.date <= w_end,
                RecoveryLog.sleep_duration_minutes.is_not(None),
            )
        ).scalars().all()
        avg_sleep = (_q1(Decimal(sum(sleep_rows)) / Decimal(len(sleep_rows)))) if sleep_rows else None

        # Steps avg
        steps_rows = db.execute(
            select(ActivityLog.steps)
            .where(
                ActivityLog.date >= w_start,
                ActivityLog.date <= w_end,
                ActivityLog.steps.is_not(None),
            )
        ).scalars().all()
        avg_steps = (_q1(Decimal(sum(steps_rows)) / Decimal(len(steps_rows)))) if steps_rows else None

        # Water avg
        water_rows = db.execute(
            select(WaterLog.date, func.sum(WaterLog.amount_ml).label("ml"))
            .where(WaterLog.date >= w_start, WaterLog.date <= w_end)
            .group_by(WaterLog.date)
        ).all()
        avg_water = (
            _q1(Decimal(sum(int(r.ml) for r in water_rows)) / Decimal(len(water_rows)))
            if water_rows else None
        )

        result.append(WeekSummary(
            week_start=w_start,
            week_end=w_end,
            avg_weight_kg=avg_wt,
            avg_calories=avg_cal,
            avg_protein_g=avg_prot,
            workout_sessions=wk_count,
            avg_sleep_minutes=avg_sleep,
            avg_steps=avg_steps,
            avg_water_ml=avg_water,
        ))

    return result


# ─────────────────────────────────────────────────────────────────────────────
# Observations (Deterministic)
# ─────────────────────────────────────────────────────────────────────────────

def _generate_observations(
    body: BodyAnalytics,
    nutrition: NutritionAnalytics,
    training: TrainingAnalytics,
    recovery: RecoveryAnalytics,
    activity: ActivityAnalytics,
    hydration: HydrationAnalytics,
    adherence: AdherenceAnalytics,
    period_days: int,
) -> List[Observation]:
    obs: List[Observation] = []

    # --- BODY ---
    if body.trend_direction in ("down", "up"):
        direction_word = "decreased" if body.trend_direction == "down" else "increased"
        obs.append(Observation(
            category="body",
            title="Weight trend",
            description=f"Body weight {direction_word} from {body.first_weight_kg} kg to {body.latest_weight_kg} kg over the period.",
            severity="info",
        ))
    if body.bmi is not None:
        obs.append(Observation(
            category="body",
            title="BMI",
            description=f"Current BMI is {body.bmi}.",
            severity="info",
        ))

    # --- NUTRITION ---
    if nutrition.days_logged > 0:
        if nutrition.protein_target_hit_pct is not None:
            hit_pct = round(float(nutrition.protein_target_hit_pct), 2)
            desc = (
                f"Protein target was reached on {nutrition.protein_target_hit_days} "
                f"of {nutrition.days_logged} logged days ({nutrition.protein_target_hit_pct}%)."
            )
            obs.append(Observation(
                category="nutrition",
                title="Protein target consistency",
                description=desc,
                severity="positive" if hit_pct >= 70.0 else ("warning" if hit_pct < 40.0 else "info"),
            ))
        if nutrition.target_calories and nutrition.avg_calories:
            gap = nutrition.avg_calories - Decimal(str(nutrition.target_calories))
            if abs(gap) > Decimal("100"):
                direction = "above" if gap > 0 else "below"
                obs.append(Observation(
                    category="nutrition",
                    title="Calorie average vs target",
                    description=f"Average calorie intake was {abs(gap).quantize(Decimal('1'))} kcal {direction} the configured target.",
                    severity="info",
                ))

    # --- TRAINING ---
    if training.total_sessions > 0:
        obs.append(Observation(
            category="training",
            title="Training frequency",
            description=f"{training.total_sessions} workout sessions completed. Average {training.avg_sessions_per_week} sessions per week.",
            severity="info",
        ))

    # --- RECOVERY ---
    if recovery.days_logged > 0 and recovery.avg_sleep_minutes is not None:
        sleep_h = int(recovery.avg_sleep_minutes) // 60
        sleep_m = int(recovery.avg_sleep_minutes) % 60
        obs.append(Observation(
            category="recovery",
            title="Average sleep",
            description=f"Average sleep was {sleep_h}h {sleep_m}m during this period.",
            severity="info",
        ))
    if recovery.days_logged > 0:
        gap = period_days - recovery.days_logged
        if gap > 0:
            obs.append(Observation(
                category="recovery",
                title="Recovery logging gaps",
                description=f"No recovery log was recorded for {gap} of {period_days} days.",
                severity="warning" if gap > period_days // 3 else "info",
            ))

    # --- ACTIVITY ---
    if activity.avg_steps is not None:
        obs.append(Observation(
            category="activity",
            title="Average daily steps",
            description=f"Average daily step count was {activity.avg_steps}.",
            severity="info",
        ))

    # --- HYDRATION ---
    if hydration.target_hit_pct is not None:
        desc = (
            f"Water target was reached on {hydration.target_hit_days} "
            f"of {hydration.days_with_logs} logged days ({hydration.target_hit_pct}%)."
        )
        obs.append(Observation(
            category="hydration",
            title="Hydration target consistency",
            description=desc,
            severity="positive" if round(float(hydration.target_hit_pct), 2) >= 70.0 else "info",
        ))

    # --- ADHERENCE ---
    if adherence.workout_pct is not None and round(float(adherence.workout_pct), 2) >= 70.0:
        obs.append(Observation(
            category="adherence",
            title="Training adherence",
            description=f"Training logged on {adherence.workout_pct}% of days in the period.",
            severity="positive",
        ))

    return obs


# ─────────────────────────────────────────────────────────────────────────────
# Data Limitations
# ─────────────────────────────────────────────────────────────────────────────

def _data_limitations(
    body: BodyAnalytics,
    nutrition: NutritionAnalytics,
    recovery: RecoveryAnalytics,
    activity: ActivityAnalytics,
    hydration: HydrationAnalytics,
    period_days: int,
) -> List[str]:
    lims: List[str] = []

    if body.days_logged == 0:
        lims.append("No weight data was logged during this period.")
    elif body.days_logged < period_days // 2:
        lims.append(f"Weight was only logged on {body.days_logged} of {period_days} days.")

    if nutrition.days_logged == 0:
        lims.append("No nutrition data was logged during this period.")
    elif nutrition.days_logged < period_days:
        missing = period_days - nutrition.days_logged
        lims.append(f"Nutrition was not logged for {missing} of {period_days} days.")

    if recovery.days_logged == 0:
        lims.append("No recovery logs were recorded during this period.")
    elif recovery.days_logged < period_days // 2:
        lims.append(f"Recovery data available for only {recovery.days_logged} of {period_days} days.")

    if activity.days_logged == 0:
        lims.append("No activity (step count) data was recorded during this period.")
    elif activity.days_logged < period_days // 2:
        lims.append(f"Activity data is missing for {period_days - activity.days_logged} of {period_days} days.")

    if hydration.days_with_logs == 0:
        lims.append("No water intake was logged during this period.")

    return lims


# ─────────────────────────────────────────────────────────────────────────────
# Public entry point
# ─────────────────────────────────────────────────────────────────────────────

def build_analytics_report(db: Session, end_date: datetime.date, days: int) -> AnalyticsReport:
    """
    Build a full analytics report for the period [end_date - days + 1, end_date].

    All dates use local calendar semantics — no UTC conversion applied here.
    """
    start_date = end_date - datetime.timedelta(days=days - 1)
    period_days = (end_date - start_date).days + 1

    profile = db.get(Profile, 1)

    period = AnalyticsPeriod(start_date=start_date, end_date=end_date, days=period_days)

    body = _body_analytics(db, start_date, end_date, profile)
    nutrition = _nutrition_analytics(db, start_date, end_date, profile)
    training, ex_progressions = _training_analytics(db, start_date, end_date, period_days, profile)
    strength = _strength_analytics(db, start_date, end_date, ex_progressions)
    recovery = _recovery_analytics(db, start_date, end_date)
    activity = _activity_analytics(db, start_date, end_date)
    hydration = _hydration_analytics(db, start_date, end_date, profile)
    adherence = _adherence_analytics(db, start_date, end_date, period_days)
    weekly = _weekly_summaries(db, start_date, end_date)

    observations = _generate_observations(
        body, nutrition, training, recovery, activity, hydration, adherence, period_days
    )
    data_limitations = _data_limitations(body, nutrition, recovery, activity, hydration, period_days)

    return AnalyticsReport(
        period=period,
        body=body,
        nutrition=nutrition,
        training=training,
        strength=strength,
        recovery=recovery,
        activity=activity,
        hydration=hydration,
        adherence=adherence,
        weekly=weekly,
        observations=observations,
        data_limitations=data_limitations,
    )
