import { api } from './client';
import { DailyNutritionResponse } from '../types';

export interface Food {
  id: number;
  name: string;
  brand: string | null;
  serving_size_g: number;
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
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

export interface MealItem {
  id: number;
  meal_id: number;
  food_id: number;
  quantity_g: number;
  calories: number;
  protein_g: number;
}

export const nutritionApi = {
  getDailySummary: (date: string) => 
    api.get<DailyNutritionResponse>('/api/nutrition/daily', { params: { date } }),
    
  getFoods: () => api.get<Food[]>('/api/foods'),
  
  createMeal: (data: { date: string; meal_type: string }) => 
    api.post<Meal>('/api/meals', data),
    
  addMealItem: (mealId: number, data: { food_id: number; quantity_g: number }) => 
    api.post<MealItem>(`/api/meals/${mealId}/items`, data),
};
