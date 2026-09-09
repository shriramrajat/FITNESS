import { api } from './client';
import { TodayResponse, DailyCheckInRequest, TodayCompletionResponse } from '../types';

export const todayApi = {
  getTodayDashboard: (date: string) => 
    api.get<TodayResponse>('/api/today', { params: { date } }),
    
  getTodayCompletion: (date: string) => 
    api.get<TodayCompletionResponse>(`/api/today/${date}/completion`),
    
  checkIn: (date: string, data: DailyCheckInRequest) => 
    api.put<{ message: string; date: string }>(`/api/today/${date}/check-in`, data),
};
