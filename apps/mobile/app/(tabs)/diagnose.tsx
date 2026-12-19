import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Image,
  TextInput,
  ActivityIndicator,
  Alert,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system';
import MultiPhotoPicker from '../../src/components/MultiPhotoPicker';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import type {
  CaseBasicInfo,
  CaseChiefComplaint,
  CaseClinicalSymptoms,
  CaseNecropsyLesions,
  CaseLabTests,
  CaseImmuneHistory,
  CaseMedicationHistory,
  CaseEnvironment,
  CaseEpidemiology,
  CaseDataAnalysis,
  EnvironmentAnalysis,
  VetCase,
} from '@qinkang/types';
import { vetDiagnosisApi } from '../../src/api/vet-diagnosis';
import { assetUrl } from '../../src/api/client';
import { useAuthStore } from '../../src/store/auth';
import {
  SYMPTOM_CATEGORIES,
  LESION_CATEGORIES,
  GENERAL_SYMPTOM_KEY,
  SPECIFIC_SYMPTOM_KEYS,
  APPEARANCE_LESION_KEY,
  SYSTEM_LESION_KEYS,
  findCategory,
} from '../../src/diagnosis/tags';
import { runDiagnosis, buildOfflineReport } from '../../src/diagnosis/rule-engine';
import { offlineCases, offlineId } from '../../src/store/offline-cases';

const SPECIES = ['鸡', '鸭', '鹅', '鸽', '其他'];
const FEEDING_MODES = ['笼养', '平养', '散养', '网养'];
const STAGES = ['育雏期', '育成期', '产蛋期', '肉鸡出栏期'];
const COURSES = ['急性(<3天)', '亚急性(3-7天)', '慢性(>7天)'];
const TRENDS = ['上升', '平稳', '下降'];
const SPREADS = ['全群同时', '逐栋传播', '零星散发'];
const REACTIONS = ['正常', '应激', '发病', '死亡'];
const EFFECTS = ['明显好转', '略有好转', '无变化', '加重'];

const BREED_OPTIONS = ['地方品种', '海兰褐', '三黄鸡', '白羽肉鸡', '罗曼蛋鸡', '海兰白', '青脚麻鸡', '乌鸡', '樱桃谷鸭', '狮头鹅', '信鸽', '其他'];
const AGE_OPTIONS = ['1', '7', '14', '21', '28', '35', '42', '60', '90', '120', '150', '180', '300', '500'];
const STOCK_OPTIONS = ['100', '500', '1000', '2000', '3000', '5000', '10000', '20000', '50000'];
const SICK_OPTIONS = ['1', '5', '10', '20', '50', '100', '200', '500', '1000', '2000'];
const DEATH_OPTIONS = ['0', '1', '5', '10', '20', '50', '100', '200', '500', '1000'];
const ONSET_OPTIONS = ['今日', '昨日', '2天前', '3天前', '1周前', '2周前', '1个月前'];
const VACCINE_OPTIONS = ['新城疫Ⅳ系', '禽流感H5+H7', '禽流感H9', '传染性支气管炎H120', '传支H52', '法氏囊', '鸡痘', '大肠杆菌', '支原体', '禽霍乱', '其他'];
const ANTIBODY_OPTIONS = ['未检测', '抗体合格', '抗体不合格', '抗体偏低', '需补免'];
const FAILURE_OPTIONS = ['无免疫失败史', '曾发生免疫失败', '疫苗应激大', '疑似野毒感染', '免疫程序不合理'];
const ALLERGY_OPTIONS = ['无', '有（不详）', '对磺胺类过敏', '对喹诺酮类过敏'];
const WITHDRAWAL_OPTIONS = ['在休药期内', '已过休药期', '未使用药物', '不清楚'];
const VENTILATION_OPTIONS = ['良好', '一般', '不良', '无通风'];
const LIGHT_OPTIONS = ['正常', '不足', '过长', '应激'];
const FEED_SENSORY_OPTIONS = ['未见异常', '霉变', '结块', '杂质', '虫蛀'];
const STAPHYLOCOCCUS_OPTIONS = ['未检出', '检出-合格', '检出-超标', '未检测'];
const TRAFFIC_OPTIONS = ['少', '一般', '频繁'];
const BIOSECURITY_OPTIONS = ['严格', '一般', '较差'];
const INTRO_OPTIONS = ['无引种', '近1月引种', '近3月引种', '近6月引种'];
const VACCINE_SRC_OPTIONS = ['正规厂家', '非正规渠道', '自配', '不清楚'];
const FLOCK_SRC_OPTIONS = ['自繁自养', '外购雏鸡', '外购青年鸡', '混合'];
const MIX_OPTIONS = ['单一种类', '鸡鸭混养', '鸡猪混养', '多种混养'];
const WILDBIRD_OPTIONS = ['无', '偶有', '频繁'];
const FARMS_OPTIONS = ['无', '周边有', '周边有疫情'];
const DISPOSAL_OPTIONS = ['无害化处理', '深埋', '焚烧', '随意丢弃'];

// 精准模板：主诉常见选项（对齐临床症状分类，减少手动输入）
const CHIEF_COMPLAINT_OPTIONS = [
  '精神沉郁、采食下降',
  '咳嗽、打喷嚏、呼吸困难',
  '拉稀腹泻、粪便异常',
  '产蛋率突然下降',
  '鸡群突然死亡增多',
  '神经症状（扭颈、瘫痪）',
  '生长发育迟缓、均匀度差',
];

// 既往病史常见选项
const PAST_HISTORY_OPTIONS = [
  '无',
  '曾患新城疫',
  '曾患禽流感',
  '曾患传染性支气管炎',
  '曾患传染性法氏囊病',
  '曾患大肠杆菌病',
  '曾患球虫病',
  '曾患支原体病',
  '曾患沙门氏菌病',
];

// 免疫程序表常用模板（精确适配常见商品蛋鸡/肉鸡程序）
const IMMUNE_PROGRAM_TEMPLATE = [
  '1日龄 马立克氏病疫苗（颈部皮下注射）',
  '7日龄 新城疫Ⅳ系+传支H120（滴鼻点眼）',
  '14日龄 传染性法氏囊中等毒力苗（饮水）',
  '21日龄 新城疫Ⅳ系+传支H52（饮水）',
  '28日龄 禽流感H5+H7灭活苗（肌注）',
  '42日龄 禽流感H9灭活苗（肌注）',
  '56日龄 新城疫灭活苗（肌注）',
];

// 常用药物快速选项
const COMMON_DRUGS = [
  '阿莫西林', '恩诺沙星', '氟苯尼考', '多西环素', '泰乐菌素', '替米考星',
  '阿莫西林克拉维酸', '地克珠利', '妥曲珠利', '磺胺氯吡嗪钠', '清瘟败毒散', '双黄连口服液',
];

// 常用保健药物快速选项
const COMMON_HEALTH_PRODUCTS = [
  '电解多维', '益生菌', '鱼肝油', '黄芪多糖', '大蒜素', '脱霉剂', '酸化剂', '维生素C',
];

// 发病经过自适应模板：根据已填写的基本信息/主诉/发病时间生成精准描述
function buildProgressionTemplate(species: string, onsetTime: string, mainProblem: string): string {
  const sp = species || '鸡';
  const onset = onsetTime || '数日前';
  const problem = mainProblem || '精神沉郁、采食下降';
  return `${sp}群于${onset}开始出现异常，主要表现为${problem}，初期症状较轻，随后逐渐加重并在群内蔓延。发病以来采食量、饮水量及产蛋情况有所变化，已采取相应处理但效果有限（请按实际情况修改补充）：`;
}

// 字符串数组的增删切换（用于常用药物/保健药物快速选择）
function toggleItem(list: string[], item: string): string[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}

const MAX_CLINICAL_PHOTOS = 15;
const MAX_NECROPSY_PHOTOS = 20;

const STEPS = [
  '基本信息',
  '主诉与病史',
  '免疫史与用药史',
  '环境检测',
  '流行病学调查',
  '临床症状检查',
  '数据分析',
  '剖检信息',
  '实验室检测结果',
];

const WAIT_TIPS = [
  '保持鸡舍通风良好，可显著降低呼吸道疾病发生。',
  '疫苗免疫后 3-7 天应减少应激，避免转群与换料。',
  '病死鸡应深埋或无害化处理，严禁随意丢弃。',
  '发现疑似禽流感等烈性传染病，请立即上报当地疫控部门。',
  '球虫病高发于潮湿环境，保持垫料干燥是关键。',
  '产蛋鸡禁用磺胺类与氟苯尼考，需注意休药期。',
  '新引进鸡群应先隔离观察 2 周以上再合群。',
  '饲料与饮水霉变是多种消化道疾病的诱因。',
];

function getMime(uri: string): string {
  const ext = uri.split('.').pop()?.split('?')[0]?.toLowerCase();
  if (ext === 'png') return 'image/png';
  if (ext === 'webp') return 'image/webp';
  if (ext === 'gif') return 'image/gif';
  return 'image/jpeg';
}

async function uriToDataUri(uri: string): Promise<string> {
  const base64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  return `data:${getMime(uri)};base64,${base64}`;
}

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ---------------- 通用子组件 ----------------

function Chip(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.chip, props.active && styles.chipActive]}
      onPress={props.onPress}
    >
      <Text style={[styles.chipText, props.active && styles.chipTextActive]}>{props.label}</Text>
    </TouchableOpacity>
  );
}

function Field(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  required?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>
        {props.label}
        {props.required ? <Text style={styles.requiredStar}> *</Text> : null}
      </Text>
      <TextInput
        style={[styles.input, props.multiline && styles.inputMulti]}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor="#aaa"
        multiline={props.multiline}
        keyboardType={props.keyboardType}
      />
    </View>
  );
}

// 下拉选择框：既能点开快速选择，又能自由输入
function SelectField(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  options: string[];
  placeholder?: string;
  keyboardType?: 'default' | 'numeric';
  required?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>
        {props.label}
        {props.required ? <Text style={styles.requiredStar}> *</Text> : null}
      </Text>
      <View style={styles.selectBox}>
        <TextInput
          style={styles.selectInput}
          value={props.value}
          onChangeText={props.onChangeText}
          placeholder={props.placeholder}
          placeholderTextColor="#aaa"
          keyboardType={props.keyboardType}
          onFocus={() => setOpen(true)}
        />
        <TouchableOpacity style={styles.selectArrow} onPress={() => setOpen((o) => !o)}>
          <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color="#9ca3af" />
        </TouchableOpacity>
      </View>
      {open ? (
        <View style={styles.optionWrap}>
          {props.options.map((o) => (
            <TouchableOpacity
              key={o}
              style={styles.optionChip}
              onPress={() => {
                props.onChangeText(o);
                setOpen(false);
              }}
            >
              <Text style={styles.optionChipText}>{o}</Text>
            </TouchableOpacity>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function NumberSelectField(props: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  options: string[];
  required?: boolean;
}) {
  return (
    <SelectField
      label={props.label}
      value={props.value ? String(props.value) : ''}
      onChangeText={(v) => props.onChange(parseInt(v, 10) || 0)}
      options={props.options}
      keyboardType="numeric"
      required={props.required}
    />
  );
}

function PhotoRow(props: { uris: string[]; onAdd: (uris: string[]) => void; onRemove: (uri: string) => void; max: number; label: string }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const pick = async () => {
    setPickerOpen(true);
  };
  const onPicked = (newUris: string[]) => {
    const next = [...props.uris];
    for (const uri of newUris) {
      if (next.length >= props.max) break;
      if (!next.includes(uri)) next.push(uri);
    }
    props.onAdd(next);
  };

  return (
    <View style={styles.photoWrap}>
      <Text style={styles.fieldLabel}>
        {props.label}（最多 {props.max} 张）
      </Text>
      <View style={styles.photoGrid}>
        {props.uris.map((uri) => (
          <View key={uri} style={styles.thumbWrap}>
            <Image source={{ uri }} style={styles.thumb} resizeMode="cover" />
            <TouchableOpacity
              style={styles.thumbRemove}
              onPress={() => props.onRemove(uri)}
            >
              <Text style={styles.thumbRemoveText}>✕</Text>
            </TouchableOpacity>
          </View>
        ))}
        {props.uris.length < props.max ? (
          <TouchableOpacity style={styles.addTile} onPress={pick}>
            <Text style={styles.addTilePlus}>＋</Text>
            <Text style={styles.addTileText}>上传</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <MultiPhotoPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={onPicked}
        max={props.max - props.uris.length}
        title={`选择${props.label}`}
      />
    </View>
  );
}

// 始终展开的分类（一般状态/外观检查）：标题 + 标签 chip 行
function AlwaysOpenChips(props: {
  label: string;
  tags: string[];
  selected: string[];
  onToggle: (tag: string) => void;
}) {
  return (
    <View style={styles.tagCat}>
      <Text style={styles.tagCatLabel}>{props.label}</Text>
      <View style={styles.tagRow}>
        {props.tags.map((tag) => {
          const active = props.selected.includes(tag);
          return (
            <TouchableOpacity
              key={tag}
              style={[styles.tag, active && styles.tagActive]}
              onPress={() => props.onToggle(tag)}
            >
              <Text style={[styles.tagText, active && styles.tagTextActive]}>
                {active ? '✓ ' : ''}{tag}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

// 分类 chip（无勾选框，选中高亮）：用于「具体症状」「系统剖检区」的网格
function CategoryChip(props: { label: string; active: boolean; onPress: () => void }) {
  return (
    <TouchableOpacity
      style={[styles.catChip, props.active && styles.catChipActive]}
      onPress={props.onPress}
    >
      <Text style={[styles.catChipText, props.active && styles.catChipTextActive]}>{props.label}</Text>
    </TouchableOpacity>
  );
}

// 带「拍照识别」的字段：拍照 → OCR 读取报告 → 填入文本，并保留上传的照片
function OcrField(props: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  photos: string[];
  onPhotos: (p: string[]) => void;
  multiline?: boolean;
  placeholder?: string;
  ocrHint: string;
  templateLabel?: string;
  onTemplate?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  // 单张照片：上传 → OCR，返回 { url, text }
  const ocrOne = async (uri: string) => {
    const dataUri = await uriToDataUri(uri);
    const up = await vetDiagnosisApi.upload([dataUri]);
    const url = up.urls[0];
    const ocr = await vetDiagnosisApi.ocr(url, props.ocrHint);
    return { url, text: (ocr.text ?? '').trim() };
  };

  const pickAndOcrCamera = async () => {
    try {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('需要权限', '请允许使用相机');
        return;
      }
      const res = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 0.8 });
      if (res.canceled || !res.assets?.length) return;

      setBusy(true);
      const { url, text } = await ocrOne(res.assets[0].uri);
      if (text) {
        props.onChangeText(props.value ? `${props.value}\n${text}` : text);
      } else {
        Alert.alert('未识别到内容', '图片中未识别到文字，请换一张更清晰的报告照片');
      }
      props.onPhotos([...props.photos, url]);
    } catch (e) {
      Alert.alert('识别失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  // 从相册多选：依次上传 + OCR，逐张填入文本并保留照片（老手机/OEM ROM 也能多选）
  const onLibraryPicked = async (uris: string[]) => {
    if (!uris.length) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      const texts: string[] = [];
      for (const uri of uris) {
        const { url, text } = await ocrOne(uri);
        urls.push(url);
        if (text) texts.push(text);
      }
      if (texts.length) {
        props.onChangeText(props.value ? `${props.value}\n${texts.join('\n')}` : texts.join('\n'));
      } else {
        Alert.alert('未识别到内容', '图片中未识别到文字，请换更清晰的报告照片');
      }
      props.onPhotos([...props.photos, ...urls]);
    } catch (e) {
      Alert.alert('识别失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const choose = () => {
    Alert.alert('拍照识别', props.ocrHint, [
      { text: '拍照', onPress: pickAndOcrCamera },
      { text: '从相册选择', onPress: () => setPickerOpen(true) },
      { text: '取消', style: 'cancel' },
    ]);
  };

  return (
    <View style={styles.fieldWrap}>
      <View style={styles.ocrFieldLabelRow}>
        <Text style={styles.fieldLabel}>{props.label}</Text>
        <View style={styles.ocrBtnRow}>
          {props.onTemplate ? (
            <TouchableOpacity style={styles.ocrBtn} onPress={props.onTemplate}>
              <Ionicons name="create-outline" size={14} color="#22C55E" />
              <Text style={styles.ocrBtnText}>{props.templateLabel ?? '使用模板'}</Text>
            </TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.ocrBtn} onPress={choose} disabled={busy}>
            {busy ? (
              <ActivityIndicator size="small" color="#22C55E" />
            ) : (
              <Ionicons name="camera-outline" size={14} color="#22C55E" />
            )}
            <Text style={styles.ocrBtnText}>{busy ? '识别中…' : '拍照识别'}</Text>
          </TouchableOpacity>
        </View>
      </View>
      <TextInput
        style={[styles.input, props.multiline && styles.inputMulti]}
        value={props.value}
        onChangeText={props.onChangeText}
        placeholder={props.placeholder}
        placeholderTextColor="#aaa"
        multiline={props.multiline}
        textAlignVertical={props.multiline ? 'top' : 'center'}
      />
      {props.photos.length ? (
        <View style={styles.ocrThumbRow}>
          {props.photos.map((u) => (
            <View key={u} style={styles.ocrThumbWrap}>
              <Image source={{ uri: assetUrl(u) }} style={styles.ocrThumb} />
              <TouchableOpacity
                style={styles.ocrThumbRemove}
                onPress={() => props.onPhotos(props.photos.filter((x) => x !== u))}
              >
                <Text style={styles.ocrThumbRemoveText}>✕</Text>
              </TouchableOpacity>
            </View>
          ))}
        </View>
      ) : null}
      <MultiPhotoPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={onLibraryPicked}
        max={9}
        title={`选择${props.label}`}
      />
    </View>
  );
}

// 提交后的过渡页：等待提示 + 时间预估 + 随机小贴士
function WaitingView() {
  const [tipIndex, setTipIndex] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTipIndex((i) => (i + 1) % WAIT_TIPS.length), 3000);
    return () => clearInterval(t);
  }, []);
  return (
    <View style={styles.waitWrap}>
      <ActivityIndicator size="large" color="#22C55E" />
      <Text style={styles.waitTitle}>AI 正在深度分析病例…</Text>
      <Text style={styles.waitSub}>综合 9 大维度信息进行鉴别诊断，预计 15–30 秒，请稍候</Text>
      <View style={styles.tipCard}>
        <Ionicons name="bulb-outline" size={16} color="#F59E0B" />
        <Text style={styles.tipText}>{WAIT_TIPS[tipIndex]}</Text>
      </View>
    </View>
  );
}

// ---------------- 主屏幕 ----------------

export default function DiagnoseScreen() {
  const token = useAuthStore((s) => s.token);
  const user = useAuthStore((s) => s.user);
  const isFarmer = user?.role === 'farmer';

  const [step, setStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [basicInfo, setBasicInfo] = useState<CaseBasicInfo>({
    species: '鸡', breed: '', ageDays: 0, stock: 0, sickCount: 0, deathCount: 0,
    feedingMode: '笼养', productionStage: '育成期',
  });
  const [chiefComplaint, setChiefComplaint] = useState<CaseChiefComplaint>({
    mainProblem: '', onsetTime: '', course: '亚急性(3-7天)', progression: '',
    mortalityTrend: '平稳', transmissionSpeed: '零星散发', pastHistory: '',
  });
  const [clinicalSymptoms, setClinicalSymptoms] = useState<Record<string, string[]>>({});
  const [clinicalChecked, setClinicalChecked] = useState<Record<string, boolean>>({});
  const [clinicalNote, setClinicalNote] = useState('');
  const [showClinicalNote, setShowClinicalNote] = useState(false);
  const [clinicalPhotos, setClinicalPhotos] = useState<string[]>([]);
  const [necropsyLesions, setNecropsyLesions] = useState<Record<string, string[]>>({});
  const [necropsyChecked, setNecropsyChecked] = useState<Record<string, boolean>>({});
  const [necropsyNote, setNecropsyNote] = useState('');
  const [showNecropsyNote, setShowNecropsyNote] = useState(false);
  const [necropsyPhotos, setNecropsyPhotos] = useState<string[]>([]);
  const [labText, setLabText] = useState<Record<string, string>>({
    serology: '', pathogen: '', bacteriology: '', parasitology: '', biochemistry: '', cbc: '',
  });
  const [labPhotos, setLabPhotos] = useState<Record<string, string[]>>({});
  const [immuneHistory, setImmuneHistory] = useState<CaseImmuneHistory>({
    program: [], lastVaccine: '', postVaccineReaction: '正常', antibodyTest: '未检测', vaccineFailureHistory: '无免疫失败史',
  });
  const [programPhotos, setProgramPhotos] = useState<string[]>([]);
  const [medicationHistory, setMedicationHistory] = useState<CaseMedicationHistory>({
    recentDrugs: [], effect: '无变化', allergyHistory: '无', healthProducts: [], withdrawalPeriod: '不清楚',
  });
  const [drugPhotos, setDrugPhotos] = useState<string[]>([]);
  const [environment, setEnvironment] = useState<CaseEnvironment>({
    temperature: '', humidity: '', ammonia: '', ventilation: '一般', light: '正常',
    waterPh: '', waterHardness: '', waterChlorine: '', waterBacteria: '',
    feedSensory: '未见异常', eColi: '', staphylococcus: '未检出',
    density: '', humanTraffic: '一般', biosecurity: '一般',
  });
  const [envAnalysis, setEnvAnalysis] = useState<EnvironmentAnalysis | null>(null);
  const [envAnalyzing, setEnvAnalyzing] = useState(false);
  const [epidemiology, setEpidemiology] = useState<CaseEpidemiology>({
    introductionHistory: '无引种', vaccineSource: '正规厂家', flockSource: '自繁自养', mixedFarming: '单一种类',
    wildBirdContact: '无', similarFarms: '无', deadBirdDisposal: '无害化处理',
  });
  const [dataAnalysis, setDataAnalysis] = useState<CaseDataAnalysis | null>(null);
  const [dataAnalyzing, setDataAnalyzing] = useState(false);

  const toggleTag = (
    setter: React.Dispatch<React.SetStateAction<Record<string, string[]>>>,
    key: string,
    tag: string,
  ) => {
    setter((prev) => {
      const cur = prev[key] ?? [];
      const next = cur.includes(tag) ? cur.filter((t) => t !== tag) : [...cur, tag];
      return { ...prev, [key]: next };
    });
  };

  const toggleClinicalChecked = (key: string) => {
    setClinicalChecked((prev) => {
      const nextChecked = !prev[key];
      if (!nextChecked) {
        // 取消勾选时清空该分类已选标签
        setClinicalSymptoms((s) => ({ ...s, [key]: [] }));
      }
      return { ...prev, [key]: nextChecked };
    });
  };

  const toggleNecropsyChecked = (key: string) => {
    setNecropsyChecked((prev) => {
      const nextChecked = !prev[key];
      if (!nextChecked) {
        setNecropsyLesions((s) => ({ ...s, [key]: [] }));
      }
      return { ...prev, [key]: nextChecked };
    });
  };

  const allSymptoms = Object.values(clinicalSymptoms).flat();
  const allLesions = Object.values(necropsyLesions).flat();

  const validate = (): string | null => {
    if (!chiefComplaint.mainProblem.trim() && allSymptoms.length === 0 && allLesions.length === 0) {
      return '请至少填写主诉，或勾选临床症状/剖检病变（否则无法诊断）';
    }
    return null;
  };

  const buildCasePayload = (imageUrls: string[]) => {
    // 把所有症状/病变分类键补齐（未选则为空数组），后端据此生成「XX未见异常」提示
    const normalizedClinical: Record<string, string[]> = {};
    for (const c of SYMPTOM_CATEGORIES) normalizedClinical[c.key] = clinicalSymptoms[c.key] ?? [];
    const normalizedLesions: Record<string, string[]> = {};
    for (const c of LESION_CATEGORIES) normalizedLesions[c.key] = necropsyLesions[c.key] ?? [];

    const labTests: CaseLabTests = {
      serology: labText.serology ? [labText.serology] : [],
      pathogen: labText.pathogen ? [labText.pathogen] : [],
      bacteriology: labText.bacteriology ? [labText.bacteriology] : [],
      parasitology: labText.parasitology ? [labText.parasitology] : [],
      biochemistry: labText.biochemistry ? [labText.biochemistry] : [],
      cbc: labText.cbc ? [labText.cbc] : [],
    };

    return {
      species: basicInfo.species,
      basicInfo,
      chiefComplaint,
      clinicalSymptoms: { ...normalizedClinical, note: clinicalNote } as unknown as CaseClinicalSymptoms,
      necropsyLesions: { ...normalizedLesions, note: necropsyNote } as unknown as CaseNecropsyLesions,
      labTests,
      immuneHistory,
      medicationHistory,
      environment,
      epidemiology,
      dataAnalysis: dataAnalysis ?? undefined,
      imageUrls,
      role: user?.role,
      subRole: user?.subRole ?? undefined,
    };
  };

  const pollUntilDone = async (id: string) => {
    for (let i = 0; i < 30; i++) {
      await delay(2000);
      const latest = await vetDiagnosisApi.get(id);
      if (latest.status === 'completed' || latest.status === 'failed') return latest;
    }
    throw new Error('诊断超时');
  };

  const saveOffline = async () => {
    const results = runDiagnosis(allSymptoms, allLesions);
    const report = buildOfflineReport(results);

    // 优先落服务端（在线且已登录时保留到云端历史）
    if (token) {
      try {
        const vc = await vetDiagnosisApi.saveOffline({
          ...buildCasePayload([]),
          diagnosisResult: report,
          confidence: report.confidence,
        });
        router.push(`/vet-diagnosis/${vc.id}`);
        return;
      } catch {
        // 服务端不可用 → 落入本地离线存储
      }
    }

    // 本地离线保存：无需网络、无需登录
    const payload = buildCasePayload([]);
    const local: VetCase = {
      id: offlineId(),
      caseNo: `离线-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
      userId: user?.id ?? 'guest',
      status: 'offline',
      species: payload.species ?? '',
      basicInfo: payload.basicInfo,
      chiefComplaint: payload.chiefComplaint,
      clinicalSymptoms: payload.clinicalSymptoms as CaseClinicalSymptoms,
      necropsyLesions: payload.necropsyLesions as CaseNecropsyLesions,
      labTests: payload.labTests,
      immuneHistory: payload.immuneHistory,
      medicationHistory: payload.medicationHistory,
      environment: payload.environment,
      epidemiology: payload.epidemiology,
      dataAnalysis: payload.dataAnalysis ?? null,
      imageUrls: [],
      diagnosisResult: report,
      diagnosisEngine: 'offline_rule',
      confidence: report.confidence,
      feedback: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await offlineCases.save(local);
    router.push(`/vet-diagnosis/${local.id}`);
  };

  const submit = async () => {
    const vErr = validate();
    if (vErr) {
      setError(vErr);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      // 已登录时尝试在线 AI 深度诊断
      if (token) {
        try {
          // 上传图片（临床 + 剖检 + 各 OCR 识别照片）
          const ocrPhotos = [
            ...Object.values(labPhotos).flat(),
            ...programPhotos,
            ...drugPhotos,
          ];
          const allPhotoUris = [...clinicalPhotos, ...necropsyPhotos];
          let urls: string[] = [];
          if (allPhotoUris.length) {
            const dataUris = await Promise.all(allPhotoUris.map(uriToDataUri));
            const uploaded = await vetDiagnosisApi.upload(dataUris);
            urls = uploaded.urls;
          }
          // OCR 照片已是 /uploads 相对路径，直接并入
          urls = [...urls, ...ocrPhotos];

          const created = await vetDiagnosisApi.createCase(buildCasePayload(urls));
          const final = await pollUntilDone(created.id);
          if (final?.status === 'completed') {
            router.push(`/vet-diagnosis/${final.id}`);
            return;
          }
        } catch {
          // 在线诊断失败（网络/AI 不可用）→ 落到离线兜底
        }
      }

      // 离线规则引擎兜底：无需网络、无需登录
      await saveOffline();
    } catch (e) {
      setError(e instanceof Error ? e.message : '诊断失败，请重试');
    } finally {
      setLoading(false);
    }
  };

  const runEnvAnalysis = async () => {
    if (!token) {
      Alert.alert('未登录', '请先登录后再使用环境因素排查分析', [
        { text: '取消', style: 'cancel' },
        { text: '去登录', onPress: () => router.push('/login') },
      ]);
      return;
    }
    setEnvAnalyzing(true);
    setEnvAnalysis(null);
    try {
      const result = await vetDiagnosisApi.environmentAnalysis(environment, basicInfo.species);
      setEnvAnalysis(result);
    } catch (e) {
      Alert.alert('分析失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setEnvAnalyzing(false);
    }
  };

  const runDataAnalysis = async () => {
    if (!token) {
      Alert.alert('未登录', '请先登录后再使用 AI 数据分析', [
        { text: '取消', style: 'cancel' },
        { text: '去登录', onPress: () => router.push('/login') },
      ]);
      return;
    }
    setDataAnalyzing(true);
    setDataAnalysis(null);
    try {
      const result = await vetDiagnosisApi.dataAnalysis(
        {
          basicInfo,
          chiefComplaint,
          clinicalSymptoms: { ...clinicalSymptoms, note: clinicalNote },
          epidemiology,
          environment,
          immuneHistory,
          medicationHistory,
        },
        basicInfo.species,
      );
      setDataAnalysis(result);
    } catch (e) {
      Alert.alert('分析失败', e instanceof Error ? e.message : '请稍后重试');
    } finally {
      setDataAnalyzing(false);
    }
  };

  const morbidity = basicInfo.stock > 0 ? (basicInfo.sickCount / basicInfo.stock) * 100 : null;
  const mortality = basicInfo.stock > 0 ? (basicInfo.deathCount / basicInfo.stock) * 100 : null;
  const caseFatality = basicInfo.sickCount > 0 ? (basicInfo.deathCount / basicInfo.sickCount) * 100 : null;

  const RISK_META: Record<string, { label: string; color: string }> = {
    low: { label: '低风险', color: '#22C55E' },
    medium: { label: '中风险', color: '#F59E0B' },
    high: { label: '高风险', color: '#F97316' },
    critical: { label: '危重', color: '#EF4444' },
  };

  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <View>
            <Text style={styles.stepTitle}>第 1 步 · 基本信息（必填）</Text>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <SelectField label="动物种类" value={basicInfo.species}
                  onChangeText={(v) => setBasicInfo({ ...basicInfo, species: v })} options={SPECIES} required />
              </View>
              <View style={styles.rowField}>
                <SelectField label="品种" value={basicInfo.breed}
                  onChangeText={(v) => setBasicInfo({ ...basicInfo, breed: v })} options={BREED_OPTIONS}
                  placeholder="可输入或选择" />
              </View>
            </View>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <NumberSelectField label="日龄(天)" value={basicInfo.ageDays}
                  onChange={(v) => setBasicInfo({ ...basicInfo, ageDays: v })} options={AGE_OPTIONS} />
              </View>
              <View style={styles.rowField}>
                <NumberSelectField label="存栏量(羽)" value={basicInfo.stock}
                  onChange={(v) => setBasicInfo({ ...basicInfo, stock: v })} options={STOCK_OPTIONS} />
              </View>
            </View>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <NumberSelectField label="发病数(羽)" value={basicInfo.sickCount}
                  onChange={(v) => setBasicInfo({ ...basicInfo, sickCount: v })} options={SICK_OPTIONS} />
              </View>
              <View style={styles.rowField}>
                <NumberSelectField label="死亡数(羽)" value={basicInfo.deathCount}
                  onChange={(v) => setBasicInfo({ ...basicInfo, deathCount: v })} options={DEATH_OPTIONS} />
              </View>
            </View>
            {(morbidity !== null || mortality !== null) ? (
              <View style={styles.rateRow}>
                {morbidity !== null ? (
                  <Text style={styles.rateText}>发病率 {morbidity.toFixed(1)}%</Text>
                ) : null}
                {mortality !== null ? (
                  <Text style={styles.rateText}>死亡率 {mortality.toFixed(1)}%</Text>
                ) : null}
              </View>
            ) : null}
            <Text style={styles.catLabel}>饲养方式</Text>
            <View style={styles.row}>
              {FEEDING_MODES.map((m) => (
                <Chip key={m} label={m} active={basicInfo.feedingMode === m}
                  onPress={() => setBasicInfo({ ...basicInfo, feedingMode: m })} />
              ))}
            </View>
            <Text style={styles.catLabel}>养殖阶段</Text>
            <View style={styles.row}>
              {STAGES.map((s) => (
                <Chip key={s} label={s} active={basicInfo.productionStage === s}
                  onPress={() => setBasicInfo({ ...basicInfo, productionStage: s })} />
              ))}
            </View>
          </View>
        );
      case 1:
        return (
          <View>
            <Text style={styles.stepTitle}>第 2 步 · 主诉与病史（必填）</Text>
            <SelectField label="主诉" required value={chiefComplaint.mainProblem}
              onChangeText={(v) => setChiefComplaint({ ...chiefComplaint, mainProblem: v })}
              options={CHIEF_COMPLAINT_OPTIONS} placeholder="选择常见主诉或自由输入" />
            <SelectField label="发病时间" value={chiefComplaint.onsetTime}
              onChangeText={(v) => setChiefComplaint({ ...chiefComplaint, onsetTime: v })} options={ONSET_OPTIONS}
              placeholder="选择或输入" />
            <Text style={styles.catLabel}>病程</Text>
            <View style={styles.row}>
              {COURSES.map((c) => (
                <Chip key={c} label={c} active={chiefComplaint.course === c}
                  onPress={() => setChiefComplaint({ ...chiefComplaint, course: c })} />
              ))}
            </View>
            <View style={styles.ocrFieldLabelRow}>
              <Text style={styles.fieldLabel}>发病经过</Text>
              <TouchableOpacity
                style={styles.ocrBtn}
                onPress={() => setChiefComplaint({ ...chiefComplaint, progression: buildProgressionTemplate(basicInfo.species, chiefComplaint.onsetTime, chiefComplaint.mainProblem) })}
              >
                <Ionicons name="create-outline" size={14} color="#22C55E" />
                <Text style={styles.ocrBtnText}>使用模板</Text>
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.input, styles.inputMulti]}
              value={chiefComplaint.progression}
              onChangeText={(v) => setChiefComplaint({ ...chiefComplaint, progression: v })}
              placeholder="先出现什么症状，后出现什么变化（可点「使用模板」快速填充后修改）"
              placeholderTextColor="#aaa"
              multiline
              textAlignVertical="top"
            />
            <Text style={styles.catLabel}>死亡率趋势 / 传播速度</Text>
            <View style={styles.row}>
              {TRENDS.map((t) => (
                <Chip key={t} label={t} active={chiefComplaint.mortalityTrend === t}
                  onPress={() => setChiefComplaint({ ...chiefComplaint, mortalityTrend: t })} />
              ))}
            </View>
            <View style={styles.row}>
              {SPREADS.map((s) => (
                <Chip key={s} label={s} active={chiefComplaint.transmissionSpeed === s}
                  onPress={() => setChiefComplaint({ ...chiefComplaint, transmissionSpeed: s })} />
              ))}
            </View>
            <SelectField label="既往病史" value={chiefComplaint.pastHistory}
              onChangeText={(v) => setChiefComplaint({ ...chiefComplaint, pastHistory: v })}
              options={PAST_HISTORY_OPTIONS} placeholder="选择或输入" />
          </View>
        );
      case 5: {
        const generalCat = findCategory(SYMPTOM_CATEGORIES, GENERAL_SYMPTOM_KEY);
        const specificCats = SPECIFIC_SYMPTOM_KEYS.map((k) => findCategory(SYMPTOM_CATEGORIES, k)!);
        return (
          <View>
            <Text style={styles.stepTitle}>第 6 步 · 临床症状检查（可勾选）</Text>
            {generalCat ? (
              <AlwaysOpenChips
                label={generalCat.label}
                tags={generalCat.tags}
                selected={clinicalSymptoms[GENERAL_SYMPTOM_KEY] ?? []}
                onToggle={(tag) => toggleTag(setClinicalSymptoms, GENERAL_SYMPTOM_KEY, tag)}
              />
            ) : null}
            <Text style={styles.catLabel}>具体症状</Text>
            <View style={styles.catGrid}>
              {specificCats.map((cat) => (
                <CategoryChip
                  key={cat.key}
                  label={cat.label}
                  active={!!clinicalChecked[cat.key]}
                  onPress={() => toggleClinicalChecked(cat.key)}
                />
              ))}
            </View>
            {specificCats
              .filter((c) => clinicalChecked[c.key])
              .map((cat) => (
                <AlwaysOpenChips
                  key={cat.key}
                  label={cat.label}
                  tags={cat.tags}
                  selected={clinicalSymptoms[cat.key] ?? []}
                  onToggle={(tag) => toggleTag(setClinicalSymptoms, cat.key, tag)}
                />
              ))}
            <PhotoRow label="临床照片" uris={clinicalPhotos}
              onAdd={setClinicalPhotos} onRemove={(u) => setClinicalPhotos((p) => p.filter((x) => x !== u))}
              max={MAX_CLINICAL_PHOTOS} />
            <TouchableOpacity
              style={styles.noteToggle}
              onPress={() => setShowClinicalNote((v) => !v)}
            >
              <Ionicons
                name={showClinicalNote ? 'checkbox' : 'square-outline'}
                size={20}
                color={showClinicalNote ? '#22C55E' : '#9ca3af'}
              />
              <Text style={styles.noteToggleText}>补充描述</Text>
            </TouchableOpacity>
            {showClinicalNote ? (
              <TextInput
                style={[styles.input, styles.inputMulti, styles.noteInput]}
                value={clinicalNote}
                onChangeText={setClinicalNote}
                placeholder="突发死亡、咯血、鼻腔分泌物或其他需要说明的症状"
                placeholderTextColor="#aaa"
                multiline
                textAlignVertical="top"
              />
            ) : null}
          </View>
        );
      }
      case 6: {
        // —— 数据看板：本地汇总 1–6 步已采集数据（零输入，离线可用）——
        const dash: { label: string; value: string; danger?: boolean }[] = [];
        if (morbidity !== null) dash.push({ label: '发病率', value: `${morbidity.toFixed(1)}%` });
        if (mortality !== null) dash.push({ label: '死亡率', value: `${mortality.toFixed(1)}%` });
        if (caseFatality !== null) dash.push({ label: '病死率', value: `${caseFatality.toFixed(1)}%` });
        dash.push({ label: '发病数', value: `${basicInfo.sickCount} 羽` });
        dash.push({ label: '死亡数', value: `${basicInfo.deathCount} 羽` });
        if (basicInfo.sickCount >= basicInfo.deathCount && basicInfo.sickCount > 0) {
          dash.push({ label: '存活发病', value: `${basicInfo.sickCount - basicInfo.deathCount} 羽` });
        }

        const immuneBits: { label: string; value: string; danger?: boolean }[] = [];
        if (immuneHistory.lastVaccine) immuneBits.push({ label: '最近免疫', value: immuneHistory.lastVaccine });
        if (immuneHistory.postVaccineReaction) {
          immuneBits.push({ label: '免疫后反应', value: immuneHistory.postVaccineReaction, danger: immuneHistory.postVaccineReaction === '应激' || immuneHistory.postVaccineReaction === '发病' || immuneHistory.postVaccineReaction === '死亡' });
        }
        if (immuneHistory.antibodyTest) {
          immuneBits.push({ label: '抗体检测', value: immuneHistory.antibodyTest, danger: immuneHistory.antibodyTest === '抗体不合格' || immuneHistory.antibodyTest === '抗体偏低' || immuneHistory.antibodyTest === '需补免' });
        }
        if (immuneHistory.vaccineFailureHistory) {
          immuneBits.push({ label: '免疫失败史', value: immuneHistory.vaccineFailureHistory, danger: immuneHistory.vaccineFailureHistory !== '无免疫失败史' });
        }

        const envBits: { label: string; value: string; danger?: boolean }[] = [];
        const ammoniaNum = parseFloat(environment.ammonia);
        if (environment.ammonia) envBits.push({ label: '氨气', value: `${environment.ammonia} ppm`, danger: !isNaN(ammoniaNum) && ammoniaNum >= 20 });
        if (environment.temperature) envBits.push({ label: '温度', value: `${environment.temperature} ℃` });
        if (environment.humidity) envBits.push({ label: '湿度', value: `${environment.humidity} %` });
        if (environment.waterPh) {
          const ph = parseFloat(environment.waterPh);
          envBits.push({ label: '水质pH', value: environment.waterPh, danger: !isNaN(ph) && (ph < 6.5 || ph > 8.5) });
        }
        const bacteriaNum = parseFloat(environment.waterBacteria);
        if (environment.waterBacteria) envBits.push({ label: '水样菌落数', value: `${environment.waterBacteria} CFU/ml`, danger: !isNaN(bacteriaNum) && bacteriaNum >= 1000 });
        if (environment.feedSensory) envBits.push({ label: '饲料感官', value: environment.feedSensory, danger: environment.feedSensory !== '未见异常' });
        const eColiNum = parseFloat(environment.eColi);
        if (environment.eColi) envBits.push({ label: '大肠杆菌', value: `${environment.eColi} CFU/ml`, danger: !isNaN(eColiNum) && eColiNum > 0 });
        if (environment.biosecurity) envBits.push({ label: '生物安全', value: environment.biosecurity, danger: environment.biosecurity === '较差' });

        const epiBits: { label: string; value: string; danger?: boolean }[] = [];
        if (epidemiology.introductionHistory) epiBits.push({ label: '引种史', value: epidemiology.introductionHistory, danger: epidemiology.introductionHistory !== '无引种' });
        if (epidemiology.wildBirdContact) epiBits.push({ label: '野鸟接触', value: epidemiology.wildBirdContact, danger: epidemiology.wildBirdContact !== '无' });
        if (epidemiology.similarFarms) epiBits.push({ label: '周边同类场', value: epidemiology.similarFarms, danger: epidemiology.similarFarms === '周边有疫情' });
        if (epidemiology.deadBirdDisposal) epiBits.push({ label: '病死鸡处理', value: epidemiology.deadBirdDisposal, danger: epidemiology.deadBirdDisposal === '随意丢弃' });

        const symptomCategoriesHit = SPECIFIC_SYMPTOM_KEYS.filter((k) => (clinicalSymptoms[k] ?? []).length > 0).length;
        const generalCount = (clinicalSymptoms[GENERAL_SYMPTOM_KEY] ?? []).length;
        const riskMeta = dataAnalysis && dataAnalysis.riskLevel ? RISK_META[dataAnalysis.riskLevel] : null;

        const renderDashRow = (item: { label: string; value: string; danger?: boolean }) => (
          <View key={item.label} style={styles.dashRow}>
            <Text style={styles.dashLabel}>{item.label}</Text>
            <Text style={[styles.dashValue, item.danger && styles.dashValueDanger]}>{item.value}</Text>
          </View>
        );

        return (
          <View>
            <Text style={styles.stepTitle}>第 7 步 · 数据分析（AI 预分析）</Text>
            <Text style={styles.dashHint}>已自动汇总前面各步数据。可在剖检前一键 AI 预分析，获取疑似病种与剖检重点。</Text>

            <View style={styles.dashCard}>
              <Text style={styles.dashCardTitle}>关键指标</Text>
              {dash.map(renderDashRow)}
            </View>

            {immuneBits.length ? (
              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>免疫状况</Text>
                {immuneBits.map(renderDashRow)}
              </View>
            ) : null}

            {envBits.length ? (
              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>环境检测</Text>
                {envBits.map(renderDashRow)}
              </View>
            ) : null}

            {epiBits.length ? (
              <View style={styles.dashCard}>
                <Text style={styles.dashCardTitle}>流行病学</Text>
                {epiBits.map(renderDashRow)}
              </View>
            ) : null}

            <View style={styles.dashCard}>
              <Text style={styles.dashCardTitle}>症状概况</Text>
              <View style={styles.dashRow}>
                <Text style={styles.dashLabel}>一般状态</Text>
                <Text style={styles.dashValue}>{generalCount} 项阳性</Text>
              </View>
              <View style={styles.dashRow}>
                <Text style={styles.dashLabel}>具体症状分类</Text>
                <Text style={styles.dashValue}>{symptomCategoriesHit} / {SPECIFIC_SYMPTOM_KEYS.length} 类阳性</Text>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.envAnalyzeBtn, dataAnalyzing && styles.envAnalyzeBtnDisabled]}
              onPress={runDataAnalysis}
              disabled={dataAnalyzing}
            >
              {dataAnalyzing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="analytics-outline" size={16} color="#fff" />
              )}
              <Text style={styles.envAnalyzeBtnText}>
                {dataAnalyzing ? 'AI 分析中…' : 'AI 数据分析'}
              </Text>
            </TouchableOpacity>

            {dataAnalysis ? (
              <View style={styles.envAnalysisCard}>
                <View style={styles.daHeaderRow}>
                  <Text style={styles.envAnalysisLabel}>数据侧研判</Text>
                  {riskMeta ? (
                    <View style={[styles.daRiskBadge, { backgroundColor: riskMeta.color }]}>
                      <Text style={styles.daRiskBadgeText}>{riskMeta.label}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={styles.envAnalysisSummary}>{dataAnalysis.summary}</Text>

                {dataAnalysis.suspectedDiseases?.length ? (
                  <View style={styles.envAnalysisSection}>
                    <Text style={styles.envAnalysisLabel}>🔍 初步疑似病种</Text>
                    {dataAnalysis.suspectedDiseases.map((s, i) => (
                      <View key={i} style={styles.daSuspectedRow}>
                        <Text style={styles.daSuspectedName}>{i + 1}. {s.disease}</Text>
                        {s.likelihood ? <Text style={styles.daSuspectedLike}>可能性：{s.likelihood}</Text> : null}
                        {s.basis ? <Text style={styles.daSuspectedBasis}>{s.basis}</Text> : null}
                      </View>
                    ))}
                  </View>
                ) : null}

                {dataAnalysis.necropsyFocus?.length ? (
                  <View style={styles.envAnalysisSection}>
                    <Text style={styles.envAnalysisLabel}>🔪 剖检重点</Text>
                    {dataAnalysis.necropsyFocus.map((r, i) => (
                      <Text key={i} style={styles.envAnalysisItem}>• {r}</Text>
                    ))}
                  </View>
                ) : null}

                {dataAnalysis.suggestedTests?.length ? (
                  <View style={styles.envAnalysisSection}>
                    <Text style={styles.envAnalysisLabel}>🧪 建议检测</Text>
                    {dataAnalysis.suggestedTests.map((s, i) => (
                      <Text key={i} style={styles.envAnalysisItem}>• {s}</Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      }
      case 7: {
        const appearanceCat = findCategory(LESION_CATEGORIES, APPEARANCE_LESION_KEY);
        const systemCats = SYSTEM_LESION_KEYS.map((k) => findCategory(LESION_CATEGORIES, k)!);
        return (
          <View>
            <Text style={styles.stepTitle}>第 8 步 · 剖检信息（可选，强烈建议）</Text>
            {appearanceCat ? (
              <AlwaysOpenChips
                label={appearanceCat.label}
                tags={appearanceCat.tags}
                selected={necropsyLesions[APPEARANCE_LESION_KEY] ?? []}
                onToggle={(tag) => toggleTag(setNecropsyLesions, APPEARANCE_LESION_KEY, tag)}
              />
            ) : null}
            <Text style={styles.catLabel}>系统剖检区</Text>
            <View style={styles.catGrid}>
              {systemCats.map((cat) => (
                <CategoryChip
                  key={cat.key}
                  label={cat.label}
                  active={!!necropsyChecked[cat.key]}
                  onPress={() => toggleNecropsyChecked(cat.key)}
                />
              ))}
            </View>
            {systemCats
              .filter((c) => necropsyChecked[c.key])
              .map((cat) => (
                <AlwaysOpenChips
                  key={cat.key}
                  label={cat.label}
                  tags={cat.tags}
                  selected={necropsyLesions[cat.key] ?? []}
                  onToggle={(tag) => toggleTag(setNecropsyLesions, cat.key, tag)}
                />
              ))}
            <TouchableOpacity
              style={styles.noteToggle}
              onPress={() => setShowNecropsyNote((v) => !v)}
            >
              <Ionicons
                name={showNecropsyNote ? 'checkbox' : 'square-outline'}
                size={20}
                color={showNecropsyNote ? '#22C55E' : '#9ca3af'}
              />
              <Text style={styles.noteToggleText}>补充描述</Text>
            </TouchableOpacity>
            {showNecropsyNote ? (
              <TextInput
                style={[styles.input, styles.inputMulti, styles.noteInput]}
                value={necropsyNote}
                onChangeText={setNecropsyNote}
                placeholder="其他需要说明的剖检所见"
                placeholderTextColor="#aaa"
                multiline
                textAlignVertical="top"
              />
            ) : null}
            <PhotoRow label="剖检照片" uris={necropsyPhotos}
              onAdd={setNecropsyPhotos} onRemove={(u) => setNecropsyPhotos((p) => p.filter((x) => x !== u))}
              max={MAX_NECROPSY_PHOTOS} />
          </View>
        );
      }
      case 8:
        return (
          <View>
            <Text style={styles.stepTitle}>第 9 步 · 实验室检测结果（可选，可拍照识别）</Text>
            {([
              ['serology', '血清学检测（如 HI 抗体滴度）'],
              ['pathogen', '病原学检测（如 PCR/病毒分离）'],
              ['bacteriology', '细菌学检测（细菌分离/药敏）'],
              ['parasitology', '寄生虫检测（粪便虫卵等）'],
              ['biochemistry', '血液生化'],
              ['cbc', '血常规'],
            ] as [string, string][]).map(([key, label]) => (
              <OcrField
                key={key}
                label={label}
                multiline
                value={labText[key]}
                onChangeText={(v) => setLabText((prev) => ({ ...prev, [key]: v }))}
                photos={labPhotos[key] ?? []}
                onPhotos={(p) => setLabPhotos((prev) => ({ ...prev, [key]: p }))}
                ocrHint={label}
                placeholder="可拍照识别检测报告，或手动输入结果"
              />
            ))}
          </View>
        );
      case 2:
        return (
          <View>
            <Text style={styles.stepTitle}>第 3 步 · 免疫史与用药史</Text>

            <Text style={styles.sectionTitle}>免疫史</Text>
            <OcrField
              label="免疫程序表"
              multiline
              value={immuneHistory.program.join('\n')}
              onChangeText={(v) => setImmuneHistory({ ...immuneHistory, program: v.split('\n').filter(Boolean) })}
              photos={programPhotos}
              onPhotos={setProgramPhotos}
              ocrHint="免疫程序表"
              placeholder="可拍照识别免疫程序表，或手动输入（每行一条）"
              templateLabel="使用模板"
              onTemplate={() => setImmuneHistory({ ...immuneHistory, program: [...immuneHistory.program, ...IMMUNE_PROGRAM_TEMPLATE.filter((p) => !immuneHistory.program.includes(p))] })}
            />
            <SelectField label="最近一次免疫" value={immuneHistory.lastVaccine}
              onChangeText={(v) => setImmuneHistory({ ...immuneHistory, lastVaccine: v })} options={VACCINE_OPTIONS}
              placeholder="选择或输入疫苗名称" />
            <Text style={styles.catLabel}>免疫后反应</Text>
            <View style={styles.row}>
              {REACTIONS.map((r) => (
                <Chip key={r} label={r} active={immuneHistory.postVaccineReaction === r}
                  onPress={() => setImmuneHistory({ ...immuneHistory, postVaccineReaction: r })} />
              ))}
            </View>
            <SelectField label="抗体检测" value={immuneHistory.antibodyTest}
              onChangeText={(v) => setImmuneHistory({ ...immuneHistory, antibodyTest: v })} options={ANTIBODY_OPTIONS}
              placeholder="选择或输入" />
            <SelectField label="免疫失败史" value={immuneHistory.vaccineFailureHistory}
              onChangeText={(v) => setImmuneHistory({ ...immuneHistory, vaccineFailureHistory: v })} options={FAILURE_OPTIONS}
              placeholder="选择或输入" />

            <Text style={styles.sectionTitle}>用药史</Text>
            <OcrField
              label="最近用药"
              multiline
              value={medicationHistory.recentDrugs.join('\n')}
              onChangeText={(v) => setMedicationHistory({ ...medicationHistory, recentDrugs: v.split('\n').filter(Boolean) })}
              photos={drugPhotos}
              onPhotos={setDrugPhotos}
              ocrHint="用药记录"
              placeholder="可拍照识别用药记录，或手动输入（每行一条）"
            />
            <Text style={styles.catLabel}>常用药物（点选快速添加）</Text>
            <View style={styles.row}>
              {COMMON_DRUGS.map((d) => (
                <Chip key={d} label={d} active={medicationHistory.recentDrugs.includes(d)}
                  onPress={() => setMedicationHistory({ ...medicationHistory, recentDrugs: toggleItem(medicationHistory.recentDrugs, d) })} />
              ))}
            </View>
            <Text style={styles.catLabel}>用药效果</Text>
            <View style={styles.row}>
              {EFFECTS.map((e) => (
                <Chip key={e} label={e} active={medicationHistory.effect === e}
                  onPress={() => setMedicationHistory({ ...medicationHistory, effect: e })} />
              ))}
            </View>
            <SelectField label="药物过敏/不良反应史" value={medicationHistory.allergyHistory}
              onChangeText={(v) => setMedicationHistory({ ...medicationHistory, allergyHistory: v })} options={ALLERGY_OPTIONS}
              placeholder="选择或输入" />
            <Text style={styles.catLabel}>常用保健药物（点选）</Text>
            <View style={styles.row}>
              {COMMON_HEALTH_PRODUCTS.map((h) => (
                <Chip key={h} label={h} active={medicationHistory.healthProducts.includes(h)}
                  onPress={() => setMedicationHistory({ ...medicationHistory, healthProducts: toggleItem(medicationHistory.healthProducts, h) })} />
              ))}
            </View>
            <SelectField label="休药期情况" value={medicationHistory.withdrawalPeriod}
              onChangeText={(v) => setMedicationHistory({ ...medicationHistory, withdrawalPeriod: v })} options={WITHDRAWAL_OPTIONS}
              placeholder="选择或输入" />
          </View>
        );
      case 3:
        return (
          <View>
            <Text style={styles.stepTitle}>第 4 步 · 环境检测（可选，可AI分析）</Text>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <Field label="温度(℃)" keyboardType="numeric" value={environment.temperature}
                  onChangeText={(v) => setEnvironment({ ...environment, temperature: v })} />
              </View>
              <View style={styles.rowField}>
                <Field label="湿度(%)" keyboardType="numeric" value={environment.humidity}
                  onChangeText={(v) => setEnvironment({ ...environment, humidity: v })} />
              </View>
            </View>
            <Field label="空气中氨气含量(ppm)" keyboardType="numeric" value={environment.ammonia}
              onChangeText={(v) => setEnvironment({ ...environment, ammonia: v })} placeholder="例如：15" />
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <SelectField label="通风" value={environment.ventilation}
                  onChangeText={(v) => setEnvironment({ ...environment, ventilation: v })} options={VENTILATION_OPTIONS} />
              </View>
              <View style={styles.rowField}>
                <SelectField label="光照" value={environment.light}
                  onChangeText={(v) => setEnvironment({ ...environment, light: v })} options={LIGHT_OPTIONS} />
              </View>
            </View>
            <Text style={styles.catLabel}>水质检测</Text>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <Field label="pH值" keyboardType="numeric" value={environment.waterPh}
                  onChangeText={(v) => setEnvironment({ ...environment, waterPh: v })} placeholder="6.5-8.5" />
              </View>
              <View style={styles.rowField}>
                <Field label="总硬度(mg/L)" keyboardType="numeric" value={environment.waterHardness}
                  onChangeText={(v) => setEnvironment({ ...environment, waterHardness: v })} />
              </View>
            </View>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <Field label="余氯(mg/L)" keyboardType="numeric" value={environment.waterChlorine}
                  onChangeText={(v) => setEnvironment({ ...environment, waterChlorine: v })} />
              </View>
              <View style={styles.rowField}>
                <Field label="水样总菌落数(CFU/ml)" keyboardType="numeric" value={environment.waterBacteria}
                  onChangeText={(v) => setEnvironment({ ...environment, waterBacteria: v })} />
              </View>
            </View>
            <SelectField label="饲料感官检测" value={environment.feedSensory}
              onChangeText={(v) => setEnvironment({ ...environment, feedSensory: v })} options={FEED_SENSORY_OPTIONS} />
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <Field label="环境中大肠杆菌总数(CFU/ml)" keyboardType="numeric" value={environment.eColi}
                  onChangeText={(v) => setEnvironment({ ...environment, eColi: v })} />
              </View>
              <View style={styles.rowField}>
                <SelectField label="金黄色葡萄球菌" value={environment.staphylococcus}
                  onChangeText={(v) => setEnvironment({ ...environment, staphylococcus: v })} options={STAPHYLOCOCCUS_OPTIONS} />
              </View>
            </View>
            <View style={styles.rowFields}>
              <View style={styles.rowField}>
                <Field label="密度(只/㎡)" keyboardType="numeric" value={environment.density}
                  onChangeText={(v) => setEnvironment({ ...environment, density: v })} />
              </View>
              <View style={styles.rowField}>
                <SelectField label="人员流动" value={environment.humanTraffic}
                  onChangeText={(v) => setEnvironment({ ...environment, humanTraffic: v })} options={TRAFFIC_OPTIONS} />
              </View>
            </View>
            <SelectField label="生物安全" value={environment.biosecurity}
              onChangeText={(v) => setEnvironment({ ...environment, biosecurity: v })} options={BIOSECURITY_OPTIONS} />
            <TouchableOpacity
              style={[styles.envAnalyzeBtn, envAnalyzing && styles.envAnalyzeBtnDisabled]}
              onPress={runEnvAnalysis}
              disabled={envAnalyzing}
            >
              {envAnalyzing ? (
                <ActivityIndicator size="small" color="#fff" />
              ) : (
                <Ionicons name="search-outline" size={16} color="#fff" />
              )}
              <Text style={styles.envAnalyzeBtnText}>
                {envAnalyzing ? 'AI 分析中…' : '环境因素排查分析'}
              </Text>
            </TouchableOpacity>
            {envAnalysis ? (
              <View style={styles.envAnalysisCard}>
                <Text style={styles.envAnalysisSummary}>{envAnalysis.summary}</Text>
                {envAnalysis.riskFactors?.length ? (
                  <View style={styles.envAnalysisSection}>
                    <Text style={styles.envAnalysisLabel}>⚠️ 风险因素</Text>
                    {envAnalysis.riskFactors.map((r, i) => (
                      <Text key={i} style={styles.envAnalysisItem}>• {r}</Text>
                    ))}
                  </View>
                ) : null}
                {envAnalysis.suggestions?.length ? (
                  <View style={styles.envAnalysisSection}>
                    <Text style={styles.envAnalysisLabel}>✅ 改善建议</Text>
                    {envAnalysis.suggestions.map((s, i) => (
                      <Text key={i} style={styles.envAnalysisItem}>• {s}</Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ) : null}
          </View>
        );
      case 4:
        return (
          <View>
            <Text style={styles.stepTitle}>第 5 步 · 流行病学调查</Text>
            <SelectField label="引种史（近6个月）" value={epidemiology.introductionHistory}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, introductionHistory: v })} options={INTRO_OPTIONS} />
            <SelectField label="疫苗来源" value={epidemiology.vaccineSource}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, vaccineSource: v })} options={VACCINE_SRC_OPTIONS} />
            <SelectField label="鸡群来源" value={epidemiology.flockSource}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, flockSource: v })} options={FLOCK_SRC_OPTIONS} />
            <SelectField label="混养情况" value={epidemiology.mixedFarming}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, mixedFarming: v })} options={MIX_OPTIONS} />
            <SelectField label="野鸟接触" value={epidemiology.wildBirdContact}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, wildBirdContact: v })} options={WILDBIRD_OPTIONS} />
            <SelectField label="同类养殖场（周边）" value={epidemiology.similarFarms}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, similarFarms: v })} options={FARMS_OPTIONS} />
            <SelectField label="病死鸡处理" value={epidemiology.deadBirdDisposal}
              onChangeText={(v) => setEpidemiology({ ...epidemiology, deadBirdDisposal: v })} options={DISPOSAL_OPTIONS} />
          </View>
        );
      default:
        return null;
    }
  };

  const progress = `${step + 1}/${STEPS.length}`;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerTitleRow}>
          <Text style={styles.title}>AI兽医诊断</Text>
          <TouchableOpacity onPress={() => router.push('/vet-diagnosis/history')}>
            <Text style={styles.libraryLink}>{isFarmer ? '诊断历史' : '病例库'}</Text>
          </TouchableOpacity>
        </View>
        <Text style={styles.subtitle}>结构化 9 维信息采集 · 豆包深度诊断 · 离线兜底</Text>
      </View>

      {loading ? (
        <WaitingView />
      ) : (
        <>
          <View style={styles.progressBar}>
            <View style={[styles.progressFill, { width: `${((step + 1) / STEPS.length) * 100}%` }]} />
          </View>
          <Text style={styles.progressText}>
            {progress} · {STEPS[step]}
          </Text>

          <ScrollView style={styles.scroll} contentContainerStyle={styles.scrollContent}>
            {renderStep()}
            {error ? (
              <View style={styles.errorBox}>
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            {step > 0 ? (
              <TouchableOpacity style={[styles.footerBtn, styles.footerBtnGhost]} onPress={() => setStep((s) => s - 1)}>
                <Text style={styles.footerBtnGhostText}>上一步</Text>
              </TouchableOpacity>
            ) : null}
            {step < STEPS.length - 1 ? (
              <TouchableOpacity style={[styles.footerBtn, styles.footerBtnPrimary]} onPress={() => setStep((s) => s + 1)}>
                <Text style={styles.footerBtnText}>下一步</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={[styles.footerBtn, styles.footerBtnPrimary]}
                onPress={submit}
              >
                <Text style={styles.footerBtnText}>提交AI诊断</Text>
              </TouchableOpacity>
            )}
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  header: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 8 },
  headerTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  libraryLink: { fontSize: 14, color: '#22C55E', fontWeight: '600' },
  title: { fontSize: 22, fontWeight: 'bold', textAlign: 'center' },
  subtitle: { fontSize: 12, color: '#888', textAlign: 'center', marginTop: 6 },
  progressBar: { height: 6, backgroundColor: '#f0f0f0', marginHorizontal: 20, borderRadius: 3, overflow: 'hidden' },
  progressFill: { height: '100%', backgroundColor: '#22C55E' },
  progressText: { textAlign: 'center', marginTop: 8, fontSize: 13, color: '#22C55E', fontWeight: '600' },
  scroll: { flex: 1 },
  scrollContent: { padding: 20, paddingBottom: 24 },
  stepTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 14 },
  catLabel: { fontSize: 14, fontWeight: '600', color: '#374151', marginTop: 14, marginBottom: 8 },
  sectionTitle: {
    fontSize: 15, fontWeight: 'bold', color: '#111', marginTop: 22, marginBottom: 4,
    paddingBottom: 8, borderBottomWidth: 1, borderBottomColor: '#f0f0f0',
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rowFields: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  rowField: { flex: 1 },
  fieldWrap: { marginTop: 12 },
  fieldLabel: { fontSize: 14, color: '#374151', fontWeight: '600', marginBottom: 6 },
  requiredStar: { color: '#EF4444' },
  input: {
    borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 12, padding: 12,
    fontSize: 14, color: '#333',
  },
  inputMulti: { minHeight: 72, textAlignVertical: 'top' },
  selectBox: {
    flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e0e0e0',
    borderRadius: 12, backgroundColor: '#fff',
  },
  selectInput: { flex: 1, padding: 12, fontSize: 14, color: '#333' },
  selectArrow: { paddingHorizontal: 12, paddingVertical: 12 },
  optionWrap: {
    flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8,
    padding: 10, backgroundColor: '#f9fafb', borderRadius: 10, borderWidth: 1, borderColor: '#eef0f2',
  },
  optionChip: {
    paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14,
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e5e7eb',
  },
  optionChipText: { fontSize: 12, color: '#374151' },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 20, backgroundColor: '#f0f0f0' },
  chipActive: { backgroundColor: '#22C55E' },
  chipText: { color: '#555', fontSize: 14 },
  chipTextActive: { color: '#fff', fontWeight: 'bold' },
  photoWrap: { marginTop: 12 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  thumbWrap: { width: 88, height: 88, borderRadius: 12, overflow: 'hidden' },
  thumb: { width: '100%', height: '100%', backgroundColor: '#f5f5f5' },
  thumbRemove: {
    position: 'absolute', top: 4, right: 4, width: 22, height: 22, borderRadius: 11,
    backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  thumbRemoveText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  addTile: {
    width: 88, height: 88, borderRadius: 12, borderWidth: 1, borderColor: '#d1d5db',
    borderStyle: 'dashed', backgroundColor: '#fafafa', alignItems: 'center', justifyContent: 'center',
  },
  addTilePlus: { fontSize: 26, color: '#22C55E', lineHeight: 28 },
  addTileText: { fontSize: 12, color: '#666', marginTop: 2 },
  tagCat: { marginTop: 14 },
  tagCatLabel: { fontSize: 14, fontWeight: '600', color: '#374151', flexShrink: 1 },
  tagRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginTop: 10 },
  catChip: {
    width: '31.5%',
    paddingVertical: 10,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: '#f5f5f5',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  catChipActive: { backgroundColor: '#dcfce7', borderColor: '#22C55E' },
  catChipText: { fontSize: 13, color: '#555' },
  catChipTextActive: { color: '#166534', fontWeight: '600' },
  tag: {
    paddingHorizontal: 12, paddingVertical: 7, borderRadius: 8, backgroundColor: '#f5f5f5',
    borderWidth: 1, borderColor: '#e5e7eb',
  },
  tagActive: { backgroundColor: '#dcfce7', borderColor: '#22C55E' },
  tagText: { fontSize: 13, color: '#555' },
  tagTextActive: { color: '#166534', fontWeight: '600' },
  noteToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  noteToggleText: { fontSize: 14, fontWeight: '600', color: '#374151' },
  noteInput: { marginTop: 10 },
  ocrFieldLabelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  ocrBtnRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: 8 },
  ocrBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 14, backgroundColor: '#ecfdf5', borderWidth: 1, borderColor: '#a7f3d0',
  },
  ocrBtnText: { fontSize: 12, color: '#16a34a', fontWeight: '600' },
  ocrThumbRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  ocrThumbWrap: { width: 64, height: 64, borderRadius: 8, overflow: 'hidden' },
  ocrThumb: { width: '100%', height: '100%', backgroundColor: '#f5f5f5' },
  ocrThumbRemove: {
    position: 'absolute', top: 2, right: 2, width: 18, height: 18, borderRadius: 9,
    backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center',
  },
  ocrThumbRemoveText: { color: '#fff', fontSize: 10, fontWeight: 'bold' },
  rateRow: {
    flexDirection: 'row', gap: 12, marginTop: 10, padding: 10, borderRadius: 10,
    backgroundColor: '#f0fdf4', borderWidth: 1, borderColor: '#bbf7d0',
  },
  rateText: { fontSize: 13, color: '#166534', fontWeight: '600' },
  envAnalyzeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 16,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: '#22C55E',
  },
  envAnalyzeBtnDisabled: { opacity: 0.6 },
  envAnalyzeBtnText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  envAnalysisCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f0fdf4',
    borderWidth: 1,
    borderColor: '#bbf7d0',
  },
  envAnalysisSummary: { fontSize: 14, color: '#166534', lineHeight: 21, fontWeight: '500' },
  envAnalysisSection: { marginTop: 10 },
  envAnalysisLabel: { fontSize: 13, color: '#166534', fontWeight: 'bold', marginBottom: 4 },
  envAnalysisItem: { fontSize: 13, color: '#374151', lineHeight: 20, marginBottom: 2 },
  dashHint: { fontSize: 13, color: '#6b7280', lineHeight: 19, marginBottom: 12 },
  dashCard: {
    marginTop: 12,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#eef0f2',
  },
  dashCardTitle: { fontSize: 14, fontWeight: 'bold', color: '#111', marginBottom: 8 },
  dashRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 4 },
  dashLabel: { fontSize: 13, color: '#6b7280' },
  dashValue: { fontSize: 13, color: '#111', fontWeight: '600' },
  dashValueDanger: { color: '#EF4444' },
  daHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  daRiskBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  daRiskBadgeText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  daSuspectedRow: { marginBottom: 8 },
  daSuspectedName: { fontSize: 13, color: '#111', fontWeight: '600' },
  daSuspectedLike: { fontSize: 12, color: '#F59E0B', marginTop: 2 },
  daSuspectedBasis: { fontSize: 12, color: '#374151', lineHeight: 18, marginTop: 2 },
  waitWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  waitTitle: { fontSize: 18, fontWeight: 'bold', color: '#111', marginTop: 20 },
  waitSub: { fontSize: 14, color: '#6b7280', textAlign: 'center', marginTop: 10, lineHeight: 20 },
  tipCard: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 28, padding: 14,
    borderRadius: 12, backgroundColor: '#fffbeb', borderWidth: 1, borderColor: '#fde68a',
  },
  tipText: { fontSize: 13, color: '#92400e', flexShrink: 1, lineHeight: 20 },
  errorBox: { marginTop: 16, padding: 12, backgroundColor: '#fef2f2', borderRadius: 12 },
  errorText: { color: '#EF4444' },
  footer: {
    flexDirection: 'row', gap: 12, padding: 16, paddingBottom: 24,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#e5e7eb',
  },
  footerBtn: { flex: 1, padding: 16, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  footerBtnPrimary: { backgroundColor: '#22C55E' },
  footerBtnGhost: { backgroundColor: '#f5f5f5' },
  footerBtnText: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  footerBtnGhostText: { color: '#666', fontSize: 16, fontWeight: '600' },
});
