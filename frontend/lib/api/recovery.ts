import { api } from './client';
import { RecoveryResponse, RecoveryUpsert } from '../types';

export const recoveryApi = {
  getRecoveryHistory: (startDate?: string, endDate?: string) => {
    const params: Record<string, string> = {};
    if (startDate) params.start_date = startDate;
    if (endDate) params.end_date = endDate;
    return api.get<RecoveryResponse[]>('/api/recovery', { params });
  },
    
  getRecovery: (date: string) => 
    api.get<RecoveryResponse>(`/api/recovery/${date}`),

  upsertRecovery: (date: string, payload: RecoveryUpsert) =>
    api.put<RecoveryResponse>(`/api/recovery/${date}`, payload),
};
