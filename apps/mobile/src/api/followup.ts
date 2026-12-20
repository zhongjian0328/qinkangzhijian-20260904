import { api } from './client';
import { FollowUpTask, VetFollowUpTask, FollowUpRecord, FollowUpSourceType, FollowUpDashboard } from '@qinkang/types';

export const followupApi = {
  generate: (sourceType: FollowUpSourceType, sourceId: string) =>
    api.post<FollowUpTask[]>('/followup/generate', { sourceType, sourceId }),
  // V5.2-A 回访照片上传（base64 data URI 数组 → URL 数组）
  upload: (images: string[]) => api.post<{ urls: string[] }>('/upload', { images }),
  list: (params?: { status?: 'pending' | 'completed'; sourceType?: FollowUpSourceType; sourceId?: string }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set('status', params.status);
    if (params?.sourceType) q.set('sourceType', params.sourceType);
    if (params?.sourceId) q.set('sourceId', params.sourceId);
    const qs = q.toString();
    return api.get<FollowUpTask[]>(`/followup/tasks${qs ? `?${qs}` : ''}`);
  },
  pendingCount: () => api.get<{ count: number }>('/followup/tasks/pending-count'),
  // V5.2-C 回访看板聚合
  dashboard: () => api.get<FollowUpDashboard>('/followup/dashboard'),
  // V5.1-C 兽医端：客户回访任务
  vetTasks: (status?: 'pending' | 'completed') =>
    api.get<VetFollowUpTask[]>(`/followup/vet/tasks${status ? `?status=${status}` : ''}`),
  getById: (id: string) => api.get<FollowUpTask>(`/followup/tasks/${id}`),
  submitRecord: (id: string, record: FollowUpRecord) =>
    api.post<FollowUpTask>(`/followup/tasks/${id}/record`, record),
  assess: (id: string) => api.post<FollowUpTask>(`/followup/tasks/${id}/assess`),
  remove: (id: string) => api.delete<{ success: boolean }>(`/followup/tasks/${id}`),
};
