// V5.0 回访中心
export type FollowUpSourceType = 'vet_case' | 'diagnosis' | 'consult';
export type FollowUpTaskStatus = 'pending' | 'completed';

// 结构化回访记录
export interface FollowUpRecord {
  flockCondition?: '痊愈' | '好转' | '稳定' | '加重';
  deathCount?: number; // 回访期间死亡数
  feedIntake?: '正常' | '下降' | '废绝';
  waterIntake?: '正常' | '下降' | '废绝';
  mentalStatus?: '良好' | '一般' | '沉郁';
  symptomChange?: string; // 症状变化描述
  medicationCompliance?: '已按方案执行' | '部分执行' | '未执行';
  notes?: string;
  photos?: string[];
  recordedByRole?: 'self' | 'vet'; // V5.1-C 记录人身份
}

// AI 转归评估
export interface FollowUpAssessment {
  outcome: string; // 转归结论
  riskLevel: 'low' | 'medium' | 'high' | 'critical' | '';
  summary: string;
  adjustTreatment: boolean; // 是否建议调整方案
  suggestions: string[];
  needVet: boolean; // 是否建议线下兽医介入
}

export interface FollowUpTask {
  id: string;
  userId: string;
  sourceType: FollowUpSourceType;
  sourceId: string;
  disease: string | null;
  dayOffset: number;
  scheduledAt: string;
  status: FollowUpTaskStatus;
  record: FollowUpRecord | null;
  assessment: FollowUpAssessment | null;
  overdue?: boolean;
  completedAt: string | null;
  notifiedAt?: string | null; // V5.1-B 到期提醒推送时间
  recordedById?: string | null; // V5.1-C 代回访人（兽医代访）
  createdAt: string;
  updatedAt: string;
}

// V5.1-C 兽医端客户回访任务（含养殖户信息）
export interface VetFollowUpTask extends FollowUpTask {
  ownerName: string;
  ownerPhone: string;
}
