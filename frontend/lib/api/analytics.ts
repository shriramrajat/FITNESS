/**
 * Analytics API client for FITNESS OS Phase 9.
 * Provides typed wrappers for GET /api/analytics/report
 */

import { api } from './client';

// ─── Period ──────────────────────────────────────────────────────────────────

export interface AnalyticsPeriod {
  start_date: string;
  end_date: string;
  days: number;
}

// ─── Body ─────────────────────────────────────────────────────────────────────

export interface BodyAnalytics {
  first_weight_kg: number | null;
  latest_weight_kg: number | null;
  change_kg: number | null;
  change_percent: number | null;
  average_weight_kg: number | null;
  min_weight_kg: number | null;
  max_weight_kg: number | null;
  trend_direction: 'down' | 'up' | 'stable' | 'insufficient_data' | null;
  bmi: number | null;
  days_logged: number;
  waist_first_cm: number | null;
  waist_latest_cm: number | null;
  waist_change_cm: number | null;
  chest_first_cm: number | null;
  chest_latest_cm: number | null;
  chest_change_cm: number | null;
  hips_first_cm: number | null;
  hips_latest_cm: number | null;
  hips_change_cm: number | null;
  left_arm_first_cm: number | null;
  left_arm_latest_cm: number | null;
  left_arm_change_cm: number | null;
  neck_first_cm: number | null;
  neck_latest_cm: number | null;
  neck_change_cm: number | null;
}

// ─── Nutrition ────────────────────────────────────────────────────────────────

export interface NutritionAnalytics {
  days_logged: number;
  avg_calories: number | null;
  target_calories: number | null;
  highest_calorie_day: number | null;
  lowest_calorie_day: number | null;
  avg_protein_g: number | null;
  target_protein_g: number | null;
  avg_protein_gap_g: number | null;
  protein_target_hit_days: number;
  protein_target_hit_pct: number | null;
  avg_carbs_g: number | null;
  avg_fat_g: number | null;
  avg_fiber_g: number | null;
}

// ─── Exercise Progression ──────────────────────────────────────────────────

export interface ExerciseProgression {
  exercise_id: number;
  exercise_name: string;
  exercise_type: string;
  first_session_date: string;
  first_top_weight_kg: number | null;
  first_top_reps: number | null;
  last_session_date: string;
  last_top_weight_kg: number | null;
  last_top_reps: number | null;
  weight_change_kg: number | null;
  reps_change: number | null;
  best_weight_kg: number | null;
  sessions_count: number;
}

// ─── Training ─────────────────────────────────────────────────────────────────

export interface TrainingAnalytics {
  total_sessions: number;
  avg_sessions_per_week: number | null;
  target_sessions_per_week: number | null;
  target_sessions_total: number | null;
  consistency_pct: number | null;
  total_sets: number;
  total_reps: number;
  total_volume_kg: number | null;
  total_duration_seconds: number;
  unique_exercises: number;
  sessions_by_plan: Record<string, number>;
  sessions_by_week: Record<string, number>;
  exercise_progressions: ExerciseProgression[];
}

// ─── Strength ─────────────────────────────────────────────────────────────────

export interface PRRecord {
  exercise_name: string;
  pr_type: string;
  value: number;
  achieved_on: string;
}

export interface StrengthAnalytics {
  prs_in_period: PRRecord[];
  total_prs_in_period: number;
  top_lifts: ExerciseProgression[];
}

// ─── Recovery ─────────────────────────────────────────────────────────────────

export interface RecoveryAnalytics {
  days_logged: number;
  avg_sleep_minutes: number | null;
  avg_sleep_quality: number | null;
  avg_energy: number | null;
  avg_soreness: number | null;
  avg_stress: number | null;
  avg_mood: number | null;
}

// ─── Activity ─────────────────────────────────────────────────────────────────

export interface ActivityAnalytics {
  days_logged: number;
  total_steps: number;
  avg_steps: number | null;
  total_active_minutes: number;
  avg_active_minutes: number | null;
}

// ─── Hydration ────────────────────────────────────────────────────────────────

export interface HydrationAnalytics {
  days_with_logs: number;
  avg_daily_water_ml: number | null;
  target_water_ml: number | null;
  target_hit_days: number;
  target_hit_pct: number | null;
  highest_day_ml: number | null;
  lowest_day_ml: number | null;
}

// ─── Adherence ────────────────────────────────────────────────────────────────

export interface AdherenceAnalytics {
  total_days: number;
  workout_days: number;
  workout_pct: number | null;
  nutrition_days: number;
  nutrition_pct: number | null;
  recovery_days: number;
  recovery_pct: number | null;
  activity_days: number;
  activity_pct: number | null;
  water_days: number;
  water_pct: number | null;
  weight_days: number;
  weight_pct: number | null;
  definition: string;
}

// ─── Weekly ───────────────────────────────────────────────────────────────────

export interface WeekSummary {
  week_start: string;
  week_end: string;
  avg_weight_kg: number | null;
  avg_calories: number | null;
  avg_protein_g: number | null;
  workout_sessions: number;
  avg_sleep_minutes: number | null;
  avg_steps: number | null;
  avg_water_ml: number | null;
}

// ─── Observations ─────────────────────────────────────────────────────────────

export interface Observation {
  category: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'positive';
}

// ─── Full Report ──────────────────────────────────────────────────────────────

export interface AnalyticsReport {
  period: AnalyticsPeriod;
  body: BodyAnalytics;
  nutrition: NutritionAnalytics;
  training: TrainingAnalytics;
  strength: StrengthAnalytics;
  recovery: RecoveryAnalytics;
  activity: ActivityAnalytics;
  hydration: HydrationAnalytics;
  adherence: AdherenceAnalytics;
  weekly: WeekSummary[];
  observations: Observation[];
  data_limitations: string[];
}

// ─── API ─────────────────────────────────────────────────────────────────────

export type AnalyticsPeriodDays = 7 | 14 | 30 | 90;

export const analyticsApi = {
  getReport: (days: number, endDate: string) =>
    api.get<AnalyticsReport>('/api/analytics/report', {
      params: { days, end_date: endDate },
    }),
};
