import { api } from './client';

export interface ExerciseCategory {
  id: number;
  name: string;
}

export interface Exercise {
  id: number;
  name: string;
  category: ExerciseCategory;
  exercise_type: string;
  is_archived?: boolean;
}

export interface WorkoutPlanExercise {
  id: number;
  plan_id: number;
  exercise_id: number;
  position: number;
  target_sets: number;
  target_reps: number | null;
  target_weight_kg: number | null;
  target_rest_seconds: number | null;
  notes: string | null;
  exercise?: Exercise;
}

export interface WorkoutPlan {
  id: number;
  name: string;
  description: string | null;
  exercises?: WorkoutPlanExercise[];
}

export interface WorkoutSet {
  id: number;
  session_id: number;
  exercise_id: number;
  set_number: number;
  weight_kg: number | null;
  bodyweight_kg: number | null;
  reps: number | null;
  duration_seconds: number | null;
  rpe: number | null;
  is_warmup: boolean;
  notes: string | null;
  logged_at?: string;
  exercise?: Exercise;
}

export interface WorkoutSession {
  id: number;
  date: string;
  plan_id: number | null;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  duration_seconds?: number | null;
  sets?: WorkoutSet[];
}

export interface ExerciseCreateRequest {
  name: string;
  category_id: number;
  exercise_type: 'weighted' | 'bodyweight' | 'bodyweight_weighted' | 'timed' | 'cardio';
  is_unilateral?: boolean;
  default_rest_seconds?: number | null;
  instructions?: string | null;
}

export const workoutApi = {
  getCategories: () => api.get<ExerciseCategory[]>('/api/exercise-categories'),
  getExercises: () => api.get<Exercise[]>('/api/exercises'),
  createExercise: (data: ExerciseCreateRequest) => api.post<Exercise>('/api/exercises', data),
  
  // Plans CRUD
  getPlans: () => api.get<WorkoutPlan[]>('/api/workout-plans'),
  getPlan: (planId: number) => api.get<WorkoutPlan>(`/api/workout-plans/${planId}`),
  createPlan: (data: { name: string; description?: string }) =>
    api.post<WorkoutPlan>('/api/workout-plans', data),
  updatePlan: (planId: number, data: { name?: string; description?: string }) =>
    api.put<WorkoutPlan>(`/api/workout-plans/${planId}`, data),
  deletePlan: (planId: number) =>
    api.delete(`/api/workout-plans/${planId}`),

  // Plan Exercises CRUD
  getPlanExercises: (planId: number) =>
    api.get<WorkoutPlanExercise[]>(`/api/workout-plans/${planId}/exercises`),
  addPlanExercise: (
    planId: number,
    data: {
      exercise_id: number;
      position: number;
      target_sets?: number;
      target_reps?: number | null;
      target_weight_kg?: number | null;
      target_rest_seconds?: number | null;
      notes?: string | null;
    }
  ) => api.post<WorkoutPlanExercise>(`/api/workout-plans/${planId}/exercises`, data),
  updatePlanExercise: (
    planId: number,
    planExerciseId: number,
    data: Partial<{
      position: number;
      target_sets: number;
      target_reps: number | null;
      target_weight_kg: number | null;
      target_rest_seconds: number | null;
      notes: string | null;
    }>
  ) => api.put<WorkoutPlanExercise>(`/api/workout-plans/${planId}/exercises/${planExerciseId}`, data),
  deletePlanExercise: (planId: number, planExerciseId: number) =>
    api.delete(`/api/workout-plans/${planId}/exercises/${planExerciseId}`),

  // Sessions API
  getSessions: (date?: string) =>
    api.get<WorkoutSession[]>('/api/workout-sessions', {
      params: date ? { date_filter: date } : undefined,
    }),
  getSession: (sessionId: number) =>
    api.get<WorkoutSession>(`/api/workout-sessions/${sessionId}`),
  startSession: (data: { date: string; plan_id: number; notes?: string; started_at: string }) =>
    api.post<WorkoutSession>('/api/workout-sessions', data),
  finishSession: (sessionId: number, data: { ended_at: string; notes?: string }) =>
    api.put<WorkoutSession>(`/api/workout-sessions/${sessionId}`, data),

  // Sets API
  getWorkoutSessionSets: (sessionId: number) =>
    api.get<WorkoutSet[]>(`/api/workout-sessions/${sessionId}/sets`),
  logSet: (sessionId: number, data: Record<string, unknown>) =>
    api.post<WorkoutSet>(`/api/workout-sessions/${sessionId}/sets`, data),
  updateWorkoutSet: (setId: number, data: Record<string, unknown>) =>
    api.put<WorkoutSet>(`/api/workout-sets/${setId}`, data),
  deleteWorkoutSet: (setId: number) =>
    api.delete(`/api/workout-sets/${setId}`),
};

