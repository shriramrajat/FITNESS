import { api } from './client';
import { WaterDailyResponse, WaterLogResponse } from '../types';

export const waterApi = {
  logWater: (date: string, amount_ml: number) =>
    api.post<WaterLogResponse>('/api/water', { date, amount_ml }),

  getDailyWater: (date: string) =>
    api.get<WaterDailyResponse>('/api/water/daily', { params: { date } }),

  getWaterLogs: (date?: string) => {
    const params: Record<string, string> = {};
    if (date) params.date = date;
    return api.get<WaterLogResponse[]>('/api/water', { params });
  },

  deleteWaterLog: (id: number) =>
    api.delete<void>(`/api/water/${id}`),
};
