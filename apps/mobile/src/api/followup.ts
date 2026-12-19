import { api } from './client';
import { FollowUpTask, FollowUpRecord, FollowUpSourceType } from '@qinkang/types';

export const followupApi = {
  generate: (sourceType: FollowUpSourceType, sourceId: string) =>
    api.post<FollowUpTask[]>('/followup/generate', { sourceType, sourceId }),
  list: (params?: { status?: 'pending' | 'completed'; sourceType?: FollowUpSourceType; sourceId?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.sourceType) q.set('sourceType', params.sourceType);
    if (params?.sourceId) q.set('sourceId', params.sourceId);
    const qs = q.toString();
    return api.get<FollowUpTask[]>(`/followup/tasks${qs ? `?${qs}` : ''}`);
  },
  pendingCount: () => api.get<{ count: number }>('/followup/tasks/pending-count'),
  getById: (id: string) => api.get<FollowUpTask>(`/followup/tasks/${id}`),
  submitRecord: (id: string, record: FollowUpRecord) =>
    api.post<FollowUpTask>(`/followup/tasks/${id}/record`, record),
  assess: (id: string) => api.post<FollowUpTask>(`/followup/tasks/${id}/assess`),
  remove: (id: string) => api.delete<{ success: boolean }>(`/followup/tasks/${id}`),
};
