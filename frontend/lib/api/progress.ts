import { api } from './client';

export interface WeightTrendDay {
  date: string;
  daily_weight: number | null;
  rolling_average_7d: number | null;
  rolling_average_14d: number | null;
  rolling_average_30d: number | null;
}

export interface WeightTrendResponse {
  trend: WeightTrendDay[];
}

export interface WeightChangeResponse {
  start_date: string | null;
  end_date: string | null;
  starting_weight_kg: number | null;
  ending_weight_kg: number | null;
  change_kg: number | null;
  change_percent: number | null;
}

export interface GoalProgressResponse {
  target_weight_kg: number | null;
  current_weight_kg: number | null;
  total_change_from_start_kg: number | null;
  remaining_to_goal_kg: number | null;
  progress_percent: number | null;
}

export interface StrengthProgressRecord {
  exercise_name: string;
  pr_type: string;
  value: number;
  achieved_on: string;
}

export interface StrengthProgressResponse {
  records: StrengthProgressRecord[];
}

export interface AdherenceResponse {
  start_date: string;
  end_date: string;
  total_days_in_period: number;
  workout_days: number;
  recovery_days: number;
  activity_days: number;
  nutrition_days: number;
  weight_logged_days: number;
  workout_adherence_percent: number;
  recovery_adherence_percent: number;
  activity_adherence_percent: number;
  nutrition_adherence_percent: number;
  weight_logging_adherence_percent: number;
}

export interface PersonalRecord {
  exercise_id?: number;
  exercise_name: string;
  pr_type: string;
  value: number;
  achieved_on?: string;
  achieved_date?: string;
}

export interface ProgressSummaryResponse {
  date: string;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  weight_change_30d_kg: number | null;
  bmi: number | null;
  recent_strength_prs: StrengthProgressRecord[];
  adherence_30d: AdherenceResponse | null;
}

export const progressApi = {
  getSummary: (date?: string) =>
    api.get<ProgressSummaryResponse>('/api/progress/summary', { params: date ? { date } : {} }),

  getWeightTrend: () =>
    api.get<WeightTrendResponse>('/api/progress/weight-trend'),

  getWeightChange: (startDate?: string, endDate?: string) => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return api.get<WeightChangeResponse>('/api/progress/weight-change', { params });
  },

  getGoalProgress: () =>
    api.get<GoalProgressResponse>('/api/progress/goal'),

  getStrengthProgress: (exerciseId?: number, startDate?: string, endDate?: string) => {
    const params: Record<string, string | number> = {};
    if (exerciseId) params.exercise_id = exerciseId;
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return api.get<StrengthProgressResponse>('/api/progress/strength', { params });
  },

  getAdherence: (startDate: string, endDate: string) =>
    api.get<AdherenceResponse>('/api/progress/adherence', {
      params: { start_date: startDate, end_date: endDate },
    }),
};

