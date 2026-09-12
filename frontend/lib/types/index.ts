// ==========================================
// PROFILE TYPES
// ==========================================
export interface Profile {
  id?: number;
  name: string;
  date_of_birth: string;
  age?: number;
  height_cm: number;
  sex: string;
  activity_level: string;
  primary_goal: string;
  target_weight_kg: number;
  daily_calorie_target: number;
  daily_protein_target_g: number;
  daily_water_target_ml: number;
  training_days_per_week: number;
  workout_preference: string;
  display_unit: string;
  created_at?: string;
  updated_at?: string;
}

// ==========================================
// TODAY TYPES
// ==========================================
export interface TodayBody {
  canonical_weight_kg: number | null;
  bmi: number | null;
  target_weight_kg: number | null;
  latest_measurements: Record<string, number> | null;
}

export interface TodayWater {
  total_ml: number;
  target_ml: number | null;
  remaining_ml: number | null;
  entry_count: number;
}

export interface TodayWorkout {
  planned: boolean | null;
  completed: boolean;
  session_id: number | null;
  duration_minutes: number | null;
}

export interface MealItem {
  id: number;
  meal_id: number;
  food_id: number;
  quantity_g: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

export interface Meal {
  id: number;
  date: string;
  meal_type: string;
  items: MealItem[];
  total_calories: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
}

export interface DailyNutritionResponse {
  date: string;
  meals?: Meal[];
  meal_count: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  total_calories?: number;
  total_protein_g?: number;
  total_carbs_g?: number;
  total_fat_g?: number;
  total_fiber_g?: number;
  calorie_target?: number | null;
  protein_target_g?: number | null;
  target_calories?: number | null;
  remaining_calories?: number | null;
  remaining_protein_g?: number | null;
}

export interface RecoveryResponse {
  id: number;
  date: string;
  sleep_duration_minutes: number | null;
  sleep_quality: number | null;
  energy_score: number | null;
  soreness_score: number | null;
  stress_score: number | null;
  mood_score: number | null;
  notes: string | null;
  logged_at: string;
}

export interface RecoveryUpsert {
  sleep_duration_minutes?: number | null;
  sleep_quality?: number | null;
  energy_score?: number | null;
  soreness_score?: number | null;
  stress_score?: number | null;
  mood_score?: number | null;
  notes?: string | null;
}

export interface WaterLogResponse {
  id: number;
  date: string;
  amount_ml: number;
  logged_at: string;
}

export interface WaterDailyResponse {
  date: string;
  total_water_ml: number;
  entry_count: number;
  daily_water_target_ml: number | null;
  remaining_water_ml: number | null;
}

export interface ActivityResponse {
  id: number;
  date: string;
  steps: number | null;
  active_minutes: number | null;
  source: string | null;
  logged_at: string;
}

export interface TodayCompletionItems {
  weight: boolean;
  nutrition: boolean;
  workout: boolean | null;
  water: boolean;
  recovery: boolean;
  activity: boolean;
}

export interface TodayCompletionResponse {
  date: string;
  items: TodayCompletionItems;
  completed_count: number;
  total_count: number;
  completion_percent: number;
}

export interface TodayResponse {
  date: string;
  profile: Profile | null;
  body: TodayBody;
  nutrition: DailyNutritionResponse | null;
  water: TodayWater;
  workout: TodayWorkout | null;
  recovery: RecoveryResponse | null;
  activity: ActivityResponse | null;
  completion: TodayCompletionResponse;
}

export interface DailyCheckInRequest {
  weight_kg?: number;
  water_amount_ml?: number;
  sleep_duration_minutes?: number;
  sleep_quality?: number;
  energy_score?: number;
  soreness_score?: number;
  stress_score?: number;
  mood_score?: number;
  recovery_notes?: string;
  steps?: number;
  active_minutes?: number;
  activity_source?: string;
}
