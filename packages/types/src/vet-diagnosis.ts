// AI兽医诊断（结构化专业诊断）类型 —— 对齐《AI兽医诊断功能开发文档_v2.md》

export interface CaseBasicInfo {
  species: string; // chicken/duck/goose/turkey/other
  breed: string;
  ageDays: number;
  stock: number;
  sickCount: number;
  deathCount: number;
  feedingMode: string;
  productionStage: string;
}

export interface CaseChiefComplaint {
  mainProblem: string;
  onsetTime: string;
  course: string; // 急性/亚急性/慢性
  progression: string;
  mortalityTrend: string;
  transmissionSpeed: string;
  pastHistory: string;
}

export interface CaseClinicalSymptoms {
  general: string[];
  digestive: string[];
  respiratory: string[];
  reproductive: string[];
  nervous: string[];
  skinMucosa: string[];
  motor: string[];
  other: string[];
  note?: string;
}

export interface CaseNecropsyLesions {
  subcutaneousMuscle: string[];
  digestive: string[];
  respiratory: string[];
  circulatory: string[];
  urinaryReproductive: string[];
  immuneOrgans: string[];
  nervous: string[];
  other: string[];
}

export interface CaseLabTests {
  serology: string[];
  pathogen: string[];
  bacteriology: string[];
  parasitology: string[];
  biochemistry: string[];
  cbc: string[];
}

export interface CaseImmuneHistory {
  program: string[];
  lastVaccine: string;
  postVaccineReaction: string;
  antibodyTest: string;
  vaccineFailureHistory: string;
}

export interface CaseMedicationHistory {
  recentDrugs: string[];
  effect: string;
  allergyHistory: string;
  healthProducts: string[];
  withdrawalPeriod: string;
}

export interface CaseEnvironment {
  temperature: string; // 温度(℃)
  humidity: string; // 湿度(%)
  ammonia: string; // 氨气含量(ppm)
  ventilation: string; // 通风
  light: string; // 光照
  waterPh: string; // 水质pH值
  waterHardness: string; // 水质总硬度(mg/L)
  waterChlorine: string; // 水质余氯(mg/L)
  waterBacteria: string; // 水样总菌落数(CFU/ml)
  feedSensory: string; // 饲料感官检测
  eColi: string; // 环境中大肠杆菌总数(CFU/ml)
  staphylococcus: string; // 金黄色葡萄球菌
  density: string; // 密度(只/㎡)
  humanTraffic: string; // 人员流动
  biosecurity: string; // 生物安全
}

/** 环境因素排查分析结果（AI 分析） */
export interface EnvironmentAnalysis {
  summary: string;
  riskFactors: string[];
  suggestions: string[];
}

export interface CaseEpidemiology {
  introductionHistory: string;
  vaccineSource: string;
  flockSource: string;
  mixedFarming: string;
  wildBirdContact: string;
  similarFarms: string;
  deadBirdDisposal: string;
}

/** 数据分析（剖检前 AI 预分析结果） */
export interface SuspectedDisease {
  disease: string;
  likelihood: string; // 高/中/低
  basis: string;
}

export interface CaseDataAnalysis {
  summary: string;
  riskLevel: 'low' | 'medium' | 'high' | 'critical' | '';
  suspectedDiseases: SuspectedDisease[];
  necropsyFocus: string[];
  suggestedTests: string[];
}

export interface VetDiagnosisResult {
  disease: string; // 首要诊断
  confidence: number; // 0-1
  severity: 'low' | 'medium' | 'high' | 'critical';
  primary: { disease: string; confidence: number };
  secondaries: { disease: string; confidence: number }[];
  excluded: string[]; // 已排除疾病及原因
  evidence: string[]; // 诊断依据
  differentialTests: string[]; // 鉴别诊断建议（实验室检测）
  treatment: {
    emergency: string[];
    medication: string[];
    immunization: string[];
    disinfection: string[];
    management: string[];
  };
  followup: string[]; // 随访建议
  disclaimer: string;
  riskWarning: string | null; // 危重预警
}

export type VetCaseStatus =
  | 'draft'
  | 'submitted'
  | 'analyzing'
  | 'completed'
  | 'failed'
  | 'offline';

export interface VetCase {
  id: string;
  caseNo: string;
  userId: string;
  status: VetCaseStatus;
  species: string;
  basicInfo: CaseBasicInfo | null;
  chiefComplaint: CaseChiefComplaint | null;
  clinicalSymptoms: CaseClinicalSymptoms | null;
  necropsyLesions: CaseNecropsyLesions | null;
  labTests: CaseLabTests | null;
  immuneHistory: CaseImmuneHistory | null;
  medicationHistory: CaseMedicationHistory | null;
  environment: CaseEnvironment | null;
  epidemiology: CaseEpidemiology | null;
  dataAnalysis: CaseDataAnalysis | null;
  imageUrls: string[];
  diagnosisResult: VetDiagnosisResult | null;
  diagnosisEngine: string | null; // doubao_2_1_turbo / offline_rule
  confidence: number | null;
  feedback: string | null;
  createdAt: string;
  updatedAt: string;
}

// 离线规则引擎诊断结果（前端本地计算）
export interface OfflineDiagnosisResult {
  disease: string;
  confidence: number; // 0-1
  riskLevel: 'low' | 'medium' | 'high' | 'critical';
  zoonotic: boolean;
  category: string;
  matchedSymptoms: string[];
  missingKeySymptoms: string[];
  secondaries: { disease: string; confidence: number }[];
  treatment: string[];
  prevention: string[];
  warnings: string[];
}

// 症状/病变标签目录
export interface SymptomTag {
  category: string;
  name: string;
}

export interface SymptomTagCategory {
  key: string;
  label: string;
  tags: string[];
}

export interface LesionTagCategory {
  key: string;
  label: string;
  tags: string[];
}
