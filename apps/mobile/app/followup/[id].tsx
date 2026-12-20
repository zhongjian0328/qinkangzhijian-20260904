import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import * as FileSystem from 'expo-file-system';
import { FollowUpTask, FollowUpRecord } from '@qinkang/types';
import { followupApi } from '../../src/api/followup';
import { assetUrl } from '../../src/api/client';
import MultiPhotoPicker from '../../src/components/MultiPhotoPicker';
import { useAuthStore } from '../../src/store/auth';

const MAX_PHOTOS = 6;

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

const CONDITION_OPTIONS = ['痊愈', '好转', '稳定', '加重'] as const;
const INTAKE_OPTIONS = ['正常', '下降', '废绝'] as const;
const MENTAL_OPTIONS = ['良好', '一般', '沉郁'] as const;
const COMPLIANCE_OPTIONS = ['已按方案执行', '部分执行', '未执行'] as const;

const RISK_META: Record<string, { label: string; color: string }> = {
  low: { label: '低风险', color: '#22C55E' },
  medium: { label: '中风险', color: '#F59E0B' },
  high: { label: '高风险', color: '#F97316' },
  critical: { label: '危重', color: '#EF4444' },
};

function ChipGroup({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: readonly string[];
  value?: string;
  onChange: (v: string) => void;
}) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View style={styles.chipRow}>
        {options.map((opt) => {
          const active = value === opt;
          return (
            <TouchableOpacity
              key={opt}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => onChange(active ? '' : opt)}
            >
              <Text style={[styles.chipText, active && styles.chipTextActive]}>{opt}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

export default function FollowupDetailScreen() {
  const router = useRouter();
  const me = useAuthStore((s) => s.user);
  const { id } = useLocalSearchParams<{ id: string }>();
  const taskId = Array.isArray(id) ? id[0] : id;

  const [task, setTask] = useState<FollowUpTask | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [assessing, setAssessing] = useState(false);

  // 表单
  const [flockCondition, setFlockCondition] = useState('');
  const [deathCount, setDeathCount] = useState('');
  const [feedIntake, setFeedIntake] = useState('');
  const [waterIntake, setWaterIntake] = useState('');
  const [mentalStatus, setMentalStatus] = useState('');
  const [symptomChange, setSymptomChange] = useState('');
  const [medicationCompliance, setMedicationCompliance] = useState('');
  const [notes, setNotes] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!taskId) return;
    try {
      const t = await followupApi.getById(taskId);
      setTask(t);
      const r = t.record;
      if (r) {
        setFlockCondition(r.flockCondition ?? '');
        setDeathCount(r.deathCount != null ? String(r.deathCount) : '');
        setFeedIntake(r.feedIntake ?? '');
        setWaterIntake(r.waterIntake ?? '');
        setMentalStatus(r.mentalStatus ?? '');
        setSymptomChange(r.symptomChange ?? '');
        setMedicationCompliance(r.medicationCompliance ?? '');
        setNotes(r.notes ?? '');
        setPhotos(r.photos ?? []);
      }
    } catch (e) {
      Alert.alert('加载失败', e instanceof Error ? e.message : '请重试');
      router.back();
    } finally {
      setLoading(false);
    }
  }, [taskId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const onPhotosPicked = async (uris: string[]) => {
    if (uris.length === 0) return;
    setUploading(true);
    try {
      const dataUris = await Promise.all(uris.map(uriToDataUri));
      const { urls } = await followupApi.upload(dataUris);
      setPhotos((prev) => [...prev, ...urls].slice(0, MAX_PHOTOS));
    } catch (e) {
      Alert.alert('照片上传失败', e instanceof Error ? e.message : '请重试');
    } finally {
      setUploading(false);
    }
  };

  const removePhoto = (url: string) => {
    Alert.alert('删除照片', '确定移除这张照片吗？', [
      { text: '取消', style: 'cancel' },
      { text: '删除', style: 'destructive', onPress: () => setPhotos((prev) => prev.filter((p) => p !== url)) },
    ]);
  };

  const submit = async () => {
    if (!task) return;
    if (!flockCondition) {
      Alert.alert('请选择鸡群整体状况', '这是回访评估的核心指标');
      return;
    }
    const record: FollowUpRecord = {
      flockCondition: flockCondition as FollowUpRecord['flockCondition'],
      deathCount: deathCount.trim() ? Number(deathCount.trim()) : undefined,
      feedIntake: (feedIntake || undefined) as FollowUpRecord['feedIntake'],
      waterIntake: (waterIntake || undefined) as FollowUpRecord['waterIntake'],
      mentalStatus: (mentalStatus || undefined) as FollowUpRecord['mentalStatus'],
      symptomChange: symptomChange.trim() || undefined,
      medicationCompliance: (medicationCompliance || undefined) as FollowUpRecord['medicationCompliance'],
      notes: notes.trim() || undefined,
      photos: photos.length > 0 ? photos : undefined,
    };
    setSaving(true);
    try {
      const updated = await followupApi.submitRecord(task.id, record);
      setTask(updated);
      Alert.alert('已保存', '回访记录已提交');
    } catch (e) {
      Alert.alert('保存失败', e instanceof Error ? e.message : '请重试');
    } finally {
      setSaving(false);
    }
  };

  const assess = async () => {
    if (!task) return;
    setAssessing(true);
    try {
      const updated = await followupApi.assess(task.id);
      setTask(updated);
    } catch (e) {
      Alert.alert('评估失败', e instanceof Error ? e.message : '请重试');
    } finally {
      setAssessing(false);
    }
  };

  if (loading || !task) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color="#22C55E" />
      </View>
    );
  }

  const done = task.status === 'completed';
  const assessment = task.assessment;
  const risk = assessment?.riskLevel ? RISK_META[assessment.riskLevel] : null;
  const isProxy = !!me && task.userId !== me.id; // 兽医代客户填写
  const wasProxyRecorded = task.record?.recordedByRole === 'vet';

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹ 返回</Text>
        </TouchableOpacity>
        <Text style={styles.title}>第 {task.dayOffset} 日回访</Text>
        <Text style={styles.subtitle}>
          {task.disease || '病情回访'} · 计划 {new Date(task.scheduledAt).toLocaleDateString('zh-CN')}
          {task.overdue && !done ? ' · 已逾期' : ''}
        </Text>
        {isProxy ? (
          <View style={styles.proxyBanner}>
            <Text style={styles.proxyBannerText}>你正在以兽医身份代客户填写本次回访</Text>
          </View>
        ) : null}
        {!isProxy && wasProxyRecorded ? (
          <View style={styles.proxyBanner}>
            <Text style={styles.proxyBannerText}>本次回访由你的兽医代为填写</Text>
          </View>
        ) : null}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>鸡群状况</Text>

        <ChipGroup label="整体状况（必选）" options={CONDITION_OPTIONS} value={flockCondition} onChange={setFlockCondition} />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>回访期间死亡数（羽）</Text>
          <TextInput
            style={styles.input}
            placeholder="填 0 表示无新增死亡"
            keyboardType="numeric"
            value={deathCount}
            onChangeText={setDeathCount}
          />
        </View>

        <ChipGroup label="采食" options={INTAKE_OPTIONS} value={feedIntake} onChange={setFeedIntake} />
        <ChipGroup label="饮水" options={INTAKE_OPTIONS} value={waterIntake} onChange={setWaterIntake} />
        <ChipGroup label="精神状态" options={MENTAL_OPTIONS} value={mentalStatus} onChange={setMentalStatus} />
        <ChipGroup label="用药执行" options={COMPLIANCE_OPTIONS} value={medicationCompliance} onChange={setMedicationCompliance} />

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>症状变化</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="如：呼吸道症状减轻，仍有零星拉稀"
            value={symptomChange}
            onChangeText={setSymptomChange}
            multiline
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>备注</Text>
          <TextInput
            style={[styles.input, styles.textarea]}
            placeholder="其他需要说明的情况"
            value={notes}
            onChangeText={setNotes}
            multiline
          />
        </View>

        <View style={styles.field}>
          <Text style={styles.fieldLabel}>现场照片（最多 {MAX_PHOTOS} 张，长按删除）</Text>
          <View style={styles.photoRow}>
            {photos.map((url) => (
              <TouchableOpacity key={url} onLongPress={() => removePhoto(url)}>
                <Image source={{ uri: assetUrl(url) }} style={styles.photoThumb} />
              </TouchableOpacity>
            ))}
            {photos.length < MAX_PHOTOS ? (
              <TouchableOpacity
                style={styles.photoAdd}
                onPress={() => setPickerOpen(true)}
                disabled={uploading}
              >
                {uploading ? (
                  <ActivityIndicator color="#22C55E" />
                ) : (
                  <Text style={styles.photoAddText}>＋{'\n'}添加照片</Text>
                )}
              </TouchableOpacity>
            ) : null}
          </View>
        </View>

        <TouchableOpacity
          style={[styles.primaryButton, saving && styles.disabled]}
          onPress={submit}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.primaryButtonText}>{done ? '更新回访记录' : '提交回访记录'}</Text>
          )}
        </TouchableOpacity>
      </View>

      {done ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>AI 转归评估</Text>
          {assessment ? (
            <>
              <View style={styles.assessHeader}>
                <View style={[styles.outcomeBadge]}>
                  <Text style={styles.outcomeText}>{assessment.outcome || '已评估'}</Text>
                </View>
                {risk ? (
                  <View style={[styles.riskBadge, { backgroundColor: risk.color }]}>
                    <Text style={styles.riskText}>{risk.label}</Text>
                  </View>
                ) : null}
              </View>
              {assessment.summary ? <Text style={styles.body}>{assessment.summary}</Text> : null}
              {assessment.adjustTreatment ? (
                <Text style={styles.warnText}>建议调整治疗方案</Text>
              ) : null}
              {assessment.needVet ? (
                <Text style={styles.warnText}>建议尽快联系执业兽医现场处置</Text>
              ) : null}
              {assessment.suggestions?.length ? (
                <View style={{ marginTop: 8 }}>
                  <Text style={styles.fieldLabel}>处置建议</Text>
                  {assessment.suggestions.map((s, i) => (
                    <Text key={i} style={styles.li}>• {s}</Text>
                  ))}
                </View>
              ) : null}
              <TouchableOpacity
                style={[styles.ghostButton, assessing && styles.disabled]}
                onPress={assess}
                disabled={assessing}
              >
                {assessing ? (
                  <ActivityIndicator color="#22C55E" />
                ) : (
                  <Text style={styles.ghostButtonText}>重新评估</Text>
                )}
              </TouchableOpacity>
            </>
          ) : (
            <TouchableOpacity
              style={[styles.primaryButton, assessing && styles.disabled]}
              onPress={assess}
              disabled={assessing}
            >
              {assessing ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.primaryButtonText}>AI 评估病情转归</Text>
              )}
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {task.sourceType === 'vet_case' ? (
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => router.push(`/vet-diagnosis/${task.sourceId}`)}
        >
          <Text style={styles.linkText}>查看原诊断报告 ›</Text>
        </TouchableOpacity>
      ) : null}
      {task.sourceType === 'diagnosis' ? (
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => router.push(`/diagnosis/${task.sourceId}`)}
        >
          <Text style={styles.linkText}>查看原图片诊断 ›</Text>
        </TouchableOpacity>
      ) : null}
      {task.sourceType === 'consult' ? (
        <TouchableOpacity
          style={styles.linkButton}
          onPress={() => router.push(`/consult-report/${task.sourceId}`)}
        >
          <Text style={styles.linkText}>查看原问诊报告 ›</Text>
        </TouchableOpacity>
      ) : null}

      <MultiPhotoPicker
        visible={pickerOpen}
        onClose={() => setPickerOpen(false)}
        onConfirm={(uris) => {
          setPickerOpen(false);
          onPhotosPicked(uris);
        }}
        max={MAX_PHOTOS - photos.length}
        title="选择回访照片"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  content: { padding: 20, paddingTop: 60, paddingBottom: 40 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#f5f5f5' },
  header: { marginBottom: 16 },
  back: { fontSize: 15, color: '#22C55E', marginBottom: 8 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#111' },
  subtitle: { fontSize: 12, color: '#888', marginTop: 4 },
  proxyBanner: {
    marginTop: 10,
    backgroundColor: '#EFF6FF',
    borderWidth: 1,
    borderColor: '#93C5FD',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  proxyBannerText: { fontSize: 12, color: '#1D4ED8', fontWeight: '600' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 16, marginBottom: 14 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', color: '#111', marginBottom: 12 },
  field: { marginBottom: 14 },
  fieldLabel: { fontSize: 13, color: '#555', fontWeight: '600', marginBottom: 8 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: '#f3f4f6',
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  chipActive: { backgroundColor: '#22C55E', borderColor: '#22C55E' },
  chipText: { fontSize: 13, color: '#4b5563' },
  chipTextActive: { color: '#fff', fontWeight: '600' },
  input: {
    borderWidth: 1,
    borderColor: '#e0e0e0',
    borderRadius: 10,
    padding: 12,
    fontSize: 14,
    color: '#333',
  },
  textarea: { minHeight: 72, textAlignVertical: 'top' },
  primaryButton: {
    marginTop: 4,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    minHeight: 46,
    justifyContent: 'center',
  },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: 'bold' },
  disabled: { opacity: 0.7 },
  ghostButton: {
    marginTop: 12,
    paddingVertical: 11,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#22C55E',
  },
  ghostButtonText: { color: '#22C55E', fontSize: 14, fontWeight: '600' },
  assessHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  outcomeBadge: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 999,
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#22C55E',
  },
  outcomeText: { color: '#166534', fontSize: 14, fontWeight: 'bold' },
  riskBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  riskText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  body: { fontSize: 14, color: '#374151', lineHeight: 21 },
  warnText: { fontSize: 13, color: '#DC2626', fontWeight: '600', marginTop: 8 },
  li: { fontSize: 14, color: '#4b5563', lineHeight: 21, marginTop: 4 },
  linkButton: { alignItems: 'center', paddingVertical: 8 },
  linkText: { color: '#22C55E', fontSize: 14, fontWeight: '600' },
  photoRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  photoThumb: { width: 88, height: 88, borderRadius: 8, backgroundColor: '#eee' },
  photoAdd: {
    width: 88,
    height: 88,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#9CA3AF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoAddText: { fontSize: 12, color: '#6B7280', textAlign: 'center', lineHeight: 18 },
});
