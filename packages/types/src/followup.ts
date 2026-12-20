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

// V5.2-C 企业端批量回访看板
export interface FollowUpDashboard {
  total: number;
  pending: number;
  completed: number;
  overdue: number; // 待回访且已逾期
  completionRate: number; // 0-100
  conditionCounts: { 痊愈: number; 好转: number; 稳定: number; 加重: number };
  // 近期「加重」预警（最近 10 条已完成且状况=加重）
  recentWorsening: {
    id: string;
    disease: string | null;
    sourceType: FollowUpSourceType;
    sourceId: string;
    dayOffset: number;
    completedAt: string | null;
    deathCount: number | null;
  }[];
}
