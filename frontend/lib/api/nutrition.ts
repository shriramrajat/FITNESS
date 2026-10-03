import { api } from './client';
import { DailyNutritionResponse } from '../types';

export interface Food {
  id: number;
  name: string;
  brand: string | null;
  serving_size_g: number;
  serving_description?: string | null;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g?: number | null;
  is_favourite?: boolean;
  is_archived?: boolean;
}

export interface MealItem {
  id: number;
  meal_id: number;
  food_id: number | null;
  food_name: string | null;
  quantity_g: number;
  snapshot_calories: number;
  snapshot_protein_g: number;
  snapshot_carbs_g: number;
  snapshot_fat_g: number;
  snapshot_fiber_g?: number | null;
  logged_at?: string;
}

export interface MealTotals {
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g?: number;
}

export interface Meal {
  id: number;
  date: string;
  meal_type: string;
  name?: string | null;
  logged_at?: string;
  items: MealItem[];
  totals?: MealTotals;
}

export interface QuickMealItem {
  id: number;
  quick_meal_id: number;
  food_id: number;
  food_name?: string | null;
  quantity_g: number;
  current_calories?: number;
  current_protein_g?: number;
}

export interface QuickMeal {
  id: number;
  name: string;
  meal_type: string;
  items: QuickMealItem[];
  totals?: MealTotals;
}

// ── Weekly Plan types ─────────────────────────────────────────────────────────

export interface WeeklyPlanOption {
  id: number;
  weekday: number;
  slot_key: string;
  option_key: string;
  quick_meal_id: number | null;
  quick_meal: QuickMeal | null;
  created_at: string;
  updated_at: string;
}

export interface WeeklyPlanDaySlot {
  slot_key: string;
  meal_type: string;
  options: { A: WeeklyPlanOption | null; B: WeeklyPlanOption | null; C: WeeklyPlanOption | null };
}

export interface WeeklyPlanDaySummary {
  weekday: number;
  weekday_name: string;
  slots: WeeklyPlanDaySlot[];
}

export interface WeeklyPlanResponse {
  days: WeeklyPlanDaySummary[];
}

export interface WeeklyAnalyticsDay {
  date: string;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  has_data: boolean;
  meets_calorie_target: boolean | null;
  meets_protein_target: boolean | null;
}

export interface WeeklyAnalyticsResponse {
  start_date: string;
  end_date: string;
  calorie_target: number | null;
  protein_target_g: number | null;
  days_with_data: number;
  avg_calories: number | null;
  avg_protein_g: number | null;
  days_meeting_calorie_target: number | null;
  days_meeting_protein_target: number | null;
  daily_breakdown: WeeklyAnalyticsDay[];
}

export interface ScaledItem {
  food_id: number;
  food_name: string;
  original_quantity_g: number;
  scaled_quantity_g: number;
  scaled_calories: number;
  scaled_protein_g: number;
  scaled_carbs_g: number;
  scaled_fat_g: number;
  scaled_fiber_g: number;
}

export interface RecipeMultiplierResponse {
  quick_meal_id: number;
  quick_meal_name: string;
  multiplier: number;
  target_servings: number;
  scaled_items: ScaledItem[];
  scaled_totals: MealTotals;
  per_serving_totals: MealTotals;
}

export interface LogDailyPlanResponse {
  date: string;
  logged_meals_count: number;
  logged_meals: Meal[];
}

export const SLOT_LABELS: Record<string, string> = {
  main_meal_1: 'Main Meal',
  short_meal: 'Short Meal',
  dinner: 'Dinner',
};

export const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const nutritionApi = {
  getDailySummary: (date: string) => 
    api.get<DailyNutritionResponse>('/api/nutrition/daily', { params: { date } }),
    
  getFoods: (search?: string) =>
    api.get<Food[]>('/api/foods', { params: search ? { search } : undefined }),

  createFood: (data: {
    name: string;
    brand?: string | null;
    serving_size_g: number;
    serving_description?: string | null;
    calories_per_100g: number;
    protein_per_100g: number;
    carbs_per_100g: number;
    fat_per_100g: number;
    fiber_per_100g?: number | null;
    is_favourite?: boolean;
  }) => api.post<Food>('/api/foods', data),

  updateFood: (foodId: number, data: Partial<Food>) =>
    api.put<Food>(`/api/foods/${foodId}`, data),

  deleteFood: (foodId: number) =>
    api.delete(`/api/foods/${foodId}`),
    
  getMeals: (date?: string) =>
    api.get<Meal[]>('/api/meals', { params: date ? { date } : undefined }),

  createMeal: (data: { date: string; meal_type: string; name?: string }) => 
    api.post<Meal>('/api/meals', data),

  deleteMeal: (mealId: number) =>
    api.delete(`/api/meals/${mealId}`),

  addMealItemFood: (mealId: number, data: { food_id: number; quantity_g: number }) => 
    api.post<MealItem>(`/api/meals/${mealId}/items`, data),

  addMealItemDirectMacros: (
    mealId: number,
    data: {
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      fiber_g?: number;
    }
  ) => api.post<MealItem>(`/api/meals/${mealId}/items`, data),

  deleteMealItem: (itemId: number) =>
    api.delete(`/api/meal-items/${itemId}`),

  getQuickMeals: () =>
    api.get<QuickMeal[]>('/api/quick-meals'),

  createQuickMeal: (data: { name: string; meal_type: string }) =>
    api.post<QuickMeal>('/api/quick-meals', data),

  updateQuickMeal: (qmId: number, data: { name?: string; meal_type?: string }) =>
    api.put<QuickMeal>(`/api/quick-meals/${qmId}`, data),

  deleteQuickMeal: (qmId: number) =>
    api.delete(`/api/quick-meals/${qmId}`),

  addQuickMealItem: (qmId: number, data: { food_id: number; quantity_g: number }) =>
    api.post<QuickMealItem>(`/api/quick-meals/${qmId}/items`, data),

  updateQuickMealItem: (itemId: number, data: { quantity_g: number }) =>
    api.put<QuickMealItem>(`/api/quick-meal-items/${itemId}`, data),

  deleteQuickMealItem: (itemId: number) =>
    api.delete(`/api/quick-meal-items/${itemId}`),

  logQuickMeal: (qmId: number, data: { date: string }) =>
    api.post<Meal>(`/api/quick-meals/${qmId}/log`, data),

  // ── Weekly Plan ────────────────────────────────────────────────────────────

  getWeeklyPlan: () =>
    api.get<WeeklyPlanResponse>('/api/nutrition/weekly-plan'),

  upsertWeeklyPlanOption: (data: {
    weekday: number;
    slot_key: string;
    option_key: string;
    quick_meal_id: number;
  }) => api.put<WeeklyPlanOption>('/api/nutrition/weekly-plan/options', data),

  deleteWeeklyPlanOption: (optionId: number) =>
    api.delete(`/api/nutrition/weekly-plan/options/${optionId}`),

  // ── Recipe Multiplier & Daily Fast Logger ───────────────────────────────────

  getRecipeMultiplier: (data: {
    quick_meal_id: number;
    multiplier: number;
    target_servings: number;
  }) => api.post<RecipeMultiplierResponse>('/api/nutrition/recipe-multiplier', data),

  logDailyPlan: (data: {
    date: string;
    selections: Record<string, string>;
  }) => api.post<LogDailyPlanResponse>('/api/nutrition/log-daily-plan', data),

  // ── Weekly Analytics ───────────────────────────────────────────────────────

  getWeeklyAnalytics: (startDate: string, endDate: string) =>
    api.get<WeeklyAnalyticsResponse>('/api/nutrition/weekly-analytics', {
      params: { start_date: startDate, end_date: endDate },
    }),
};


