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

export const nutritionApi = {
  getDailySummary: (date: string) => 
    api.get<DailyNutritionResponse>('/api/nutrition/daily', { params: { date } }),
    
  getFoods: (search?: string) =>
    api.get<Food[]>('/api/foods', { params: search ? { search } : undefined }),
    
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

  logQuickMeal: (qmId: number, data: { date: string }) =>
    api.post<Meal>(`/api/quick-meals/${qmId}/log`, data),
};
