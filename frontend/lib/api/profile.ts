import { api } from './client';
import { Profile } from '../types';

export const profileApi = {
  getProfile: () => api.get<Profile>('/api/profile'),
  updateProfile: (data: Partial<Profile>) => api.put<Profile>('/api/profile', data),
};
