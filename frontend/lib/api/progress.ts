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

const toNum = (val: unknown): number | null => {
  if (val == null || val === '') return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
};

export const progressApi = {
  getSummary: async (date?: string) => {
    const res = await api.get<ProgressSummaryResponse>('/api/progress/summary', { params: date ? { date } : {} });
    if (!res) return res;
    return {
      ...res,
      current_weight_kg: toNum(res.current_weight_kg),
      target_weight_kg: toNum(res.target_weight_kg),
      weight_change_30d_kg: toNum(res.weight_change_30d_kg),
      bmi: toNum(res.bmi),
      recent_strength_prs: Array.isArray(res.recent_strength_prs)
        ? res.recent_strength_prs.map((r) => ({ ...r, value: toNum(r.value) ?? 0 }))
        : [],
    };
  },

  getWeightTrend: async () => {
    const res = await api.get<WeightTrendResponse>('/api/progress/weight-trend');
    if (!res || !Array.isArray(res.trend)) return res;
    return {
      trend: res.trend.map((day) => ({
        ...day,
        daily_weight: toNum(day.daily_weight),
        rolling_average_7d: toNum(day.rolling_average_7d),
        rolling_average_14d: toNum(day.rolling_average_14d),
        rolling_average_30d: toNum(day.rolling_average_30d),
      })),
    };
  },

  getWeightChange: async (startDate?: string, endDate?: string) => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    const res = await api.get<WeightChangeResponse>('/api/progress/weight-change', { params });
    if (!res) return res;
    return {
      ...res,
      starting_weight_kg: toNum(res.starting_weight_kg),
      ending_weight_kg: toNum(res.ending_weight_kg),
      change_kg: toNum(res.change_kg),
      change_percent: toNum(res.change_percent),
    };
  },

  getGoalProgress: async () => {
    const res = await api.get<GoalProgressResponse>('/api/progress/goal');
    if (!res) return res;
    return {
      ...res,
      target_weight_kg: toNum(res.target_weight_kg),
      current_weight_kg: toNum(res.current_weight_kg),
      total_change_from_start_kg: toNum(res.total_change_from_start_kg),
      remaining_to_goal_kg: toNum(res.remaining_to_goal_kg),
      progress_percent: toNum(res.progress_percent),
    };
  },

  getStrengthProgress: async (exerciseId?: number, startDate?: string, endDate?: string) => {
    const params: Record<string, string | number> = {};
    if (exerciseId) params.exercise_id = exerciseId;
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    const res = await api.get<StrengthProgressResponse>('/api/progress/strength', { params });
    if (!res || !Array.isArray(res.records)) return res;
    return {
      records: res.records.map((r) => ({
        ...r,
        value: toNum(r.value) ?? 0,
      })),
    };
  },

  getAdherence: (startDate: string, endDate: string) =>
    api.get<AdherenceResponse>('/api/progress/adherence', {
      params: { start_date: startDate, end_date: endDate },
    }),
};

