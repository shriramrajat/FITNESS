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
  exercise_id: number;
  exercise_name: string;
  pr_type: string;
  value: number;
  achieved_date: string;
}

export interface ProgressSummaryResponse {
  date: string;
  current_weight_kg: number | null;
  target_weight_kg: number | null;
  weight_change_30d_kg: number | null;
  bmi: number | null;
  recent_strength_prs: PersonalRecord[];
  adherence_30d: AdherenceResponse | null;
}

export const progressApi = {
  getSummary: (date: string) =>
    api.get<ProgressSummaryResponse>('/api/progress/summary', { params: { date } }),

  getWeightTrend: (days: number = 30) =>
    api.get<WeightTrendResponse>('/api/progress/weight/trend', { params: { days } }),

  getAdherence: (startDate: string, endDate: string) =>
    api.get<AdherenceResponse>('/api/progress/adherence', {
      params: { start_date: startDate, end_date: endDate },
    }),
};
