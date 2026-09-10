import { api } from './client';

export interface Exercise {
  id: number;
  name: string;
  category: { id: number; name: string };
  exercise_type: string;
}

export interface WorkoutPlanExercise {
  exercise_id: number;
  sets: number;
  reps: number | null;
  order: number;
}

export interface WorkoutPlan {
  id: number;
  name: string;
  description: string;
  exercises: WorkoutPlanExercise[];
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
  distance_km: number | null;
  rpe: number | null;
  is_warmup: boolean;
  notes: string | null;
}

export interface WorkoutSession {
  id: number;
  date: string;
  plan_id: number | null;
  started_at: string;
  ended_at: string | null;
  notes: string | null;
  sets: WorkoutSet[];
}

export const workoutApi = {
  getExercises: () => api.get<Exercise[]>('/api/exercises'),
  getPlans: () => api.get<WorkoutPlan[]>('/api/workout-plans'),
  getSessions: (date: string) =>
    api.get<WorkoutSession[]>('/api/workout-sessions', { params: { date } }),

  startSession: (data: { date: string; plan_id?: number; notes?: string; started_at?: string }) =>
    api.post<WorkoutSession>('/api/workout-sessions', {
      started_at: new Date().toISOString(),
      ...data,
    }),

  finishSession: (sessionId: number, data: { ended_at: string }) =>
    api.put<WorkoutSession>(`/api/workout-sessions/${sessionId}`, data),

  logSet: (sessionId: number, data: Record<string, unknown>) =>
    api.post<WorkoutSet>(`/api/workout-sessions/${sessionId}/sets`, data),
};
