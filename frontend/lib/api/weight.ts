import { api } from './client';

export interface CanonicalWeightResponse {
  date: string;
  canonical_weight_kg: number;
  entry_count: number;
}

export interface WeightEntryResponse {
  id: number;
  date: string;
  weight_kg: number;
  logged_at: string;
  notes: string | null;
}

export interface DailyWeightHistoryResponse {
  date: string;
  weight_kg: number;
}

export const weightApi = {
  getCanonicalWeight: (date: string) =>
    api.get<CanonicalWeightResponse>('/api/weight/daily', { params: { date } }),

  getWeightHistory: async (startDate?: string, endDate?: string) => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    const res = await api.get<DailyWeightHistoryResponse[]>('/api/weight/history', { params });
    if (!Array.isArray(res)) return res;
    return res.map((item) => ({
      ...item,
      weight_kg: item.weight_kg != null && (item.weight_kg as unknown) !== '' ? Number(item.weight_kg) : 0,
    }));
  },

  getWeightEntries: (date?: string) => {
    const params: Record<string, string> = {};
    if (date) params.date = date;
    return api.get<WeightEntryResponse[]>('/api/weight', { params });
  },

  logWeight: (date: string, weight_kg: number, notes?: string) =>
    api.post<WeightEntryResponse>('/api/weight', { date, weight_kg, notes }),

  updateWeight: (id: number, weight_kg: number, notes?: string) =>
    api.put<WeightEntryResponse>(`/api/weight/${id}`, { weight_kg, notes }),
};
