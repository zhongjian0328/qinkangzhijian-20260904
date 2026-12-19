import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Image,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { Diagnosis, VetCase, ConsultSession } from '@qinkang/types';
import { diagnosisApi } from '../../src/api/diagnosis';
import { vetDiagnosisApi } from '../../src/api/vet-diagnosis';
import { consultApi } from '../../src/api/consult';
import { followupApi } from '../../src/api/followup';
import { assetUrl } from '../../src/api/client';
import { useAuthStore } from '../../src/store/auth';

const STATUS_LABEL: Record<string, { text: string; color: string }> = {
  pending: { text: '排队中', color: '#F59E0B' },
  analyzing: { text: '分析中', color: '#F59E0B' },
  completed: { text: '已完成', color: '#22C55E' },
  failed: { text: '失败', color: '#EF4444' },
};

const VET_STATUS_LABEL: Record<string, { text: string; color: string }> = {
  submitted: { text: '已提交', color: '#F59E0B' },
  analyzing: { text: '分析中', color: '#F59E0B' },
  completed: { text: '已完成', color: '#22C55E' },
  failed: { text: '失败', color: '#EF4444' },
  offline: { text: '离线诊断', color: '#3B82F6' },
};

type RecentKind = 'diagnosis' | 'vet' | 'consult';

interface RecentItem {
  id: string;
  kind: RecentKind;
  kindLabel: string;
  title: string;
  date: string;
  badge: { text: string; color: string };
  imageUrl?: string;
  route: string;
}

const KIND_LABEL: Record<RecentKind, string> = {
  diagnosis: '图片诊断',
  vet: 'AI诊断',
  consult: 'AI问诊',
};

const KIND_ICON: Record<RecentKind, string> = {
  diagnosis: '📷',
  vet: '🩺',
  consult: '💬',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function HomeScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const [recent, setRecent] = useState<RecentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [pendingFollowups, setPendingFollowups] = useState(0);

  const loadRecent = useCallback(async () => {
    setLoading(true);
    try {
      const [diags, vetCases, sessions, followupCount] = await Promise.all([
        diagnosisApi.list({ take: 10 }).catch(() => [] as Diagnosis[]),
        vetDiagnosisApi.list({ take: 10 }).catch(() => [] as VetCase[]),
        consultApi.list().catch(() => [] as ConsultSession[]),
        followupApi.pendingCount().catch(() => ({ count: 0 })),
      ]);
      setPendingFollowups(followupCount.count);

      const items: RecentItem[] = [];

      for (const d of diags) {
        const status = STATUS_LABEL[d.status] ?? STATUS_LABEL.pending;
        const title =
          d.status === 'completed' && d.aiResult?.disease ? d.aiResult.disease : status.text;
        items.push({
          id: d.id,
          kind: 'diagnosis',
          kindLabel: KIND_LABEL.diagnosis,
          title,
          date: d.createdAt,
          badge: status,
          imageUrl: d.imageUrls?.[0],
          route: `/diagnosis/${d.id}`,
        });
      }

      for (const vc of vetCases) {
        const status = VET_STATUS_LABEL[vc.status] ?? { text: vc.status, color: '#999' };
        const disease = vc.diagnosisResult?.disease;
        const title = disease
          ? disease
          : vc.status === 'failed'
          ? '诊断失败'
          : status.text;
        items.push({
          id: vc.id,
          kind: 'vet',
          kindLabel: KIND_LABEL.vet,
          title,
          date: vc.createdAt,
          badge: status,
          imageUrl: vc.imageUrls?.[0],
          route: `/vet-diagnosis/${vc.id}`,
        });
      }

      for (const s of sessions) {
        const diag = (s.messages ?? []).find((m) => m.diagnosis?.preliminaryDiagnosis)?.diagnosis;
        const title = diag?.preliminaryDiagnosis ?? s.title ?? 'AI 问诊';
        items.push({
          id: s.id,
          kind: 'consult',
          kindLabel: KIND_LABEL.consult,
          title,
          date: s.updatedAt,
          badge: diag
            ? { text: '有结论', color: '#22C55E' }
            : { text: '问诊中', color: '#9CA3AF' },
          route: `/consult-report/${s.id}`,
        });
      }

      items.sort((a, b) => (a.date < b.date ? 1 : -1));
      setRecent(items.slice(0, 20));
    } catch {
      setRecent([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadRecent();
    }, [loadRecent]),
  );

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.greeting}>欢迎使用禽康智检{user?.username ? `，${user.username}` : ''}</Text>
        <Text style={styles.subGreeting}>AI辅助禽类疾病诊断</Text>
      </View>

      <View style={styles.quickActions}>
        <TouchableOpacity
          style={[styles.actionCard, styles.primaryAction]}
          onPress={() => router.push('/diagnose')}
        >
          <Text style={styles.actionTitle}>📷 开始诊断</Text>
          <Text style={styles.actionDesc}>结构化采集 + AI 深度诊断</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.actionCard} onPress={() => router.push('/houses')}>
          <Text style={[styles.actionTitle, styles.secondaryActionTitle]}>🏠 禽舍管理</Text>
          <Text style={[styles.actionDesc, styles.secondaryActionDesc]}>管理禽舍与环境数据</Text>
        </TouchableOpacity>
      </View>

      {user?.role === 'farmer' ? (
        <View style={styles.quickActions}>
          <TouchableOpacity style={styles.actionCard} onPress={() => router.push('/immunization')}>
            <Text style={[styles.actionTitle, styles.secondaryActionTitle]}>💉 免疫记录</Text>
            <Text style={[styles.actionDesc, styles.secondaryActionDesc]}>疫苗接种记录与到期提醒</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      {pendingFollowups > 0 ? (
        <TouchableOpacity style={styles.followupReminder} onPress={() => router.push('/followup')}>
          <Text style={styles.followupReminderIcon}>📋</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.followupReminderTitle}>有 {pendingFollowups} 个待回访任务</Text>
            <Text style={styles.followupReminderDesc}>诊疗后第 1/3/7 日回访，跟踪病情转归</Text>
          </View>
          <Text style={styles.followupReminderArrow}>›</Text>
        </TouchableOpacity>
      ) : null}

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>最近诊断</Text>
          {recent.length > 0 ? (
            <TouchableOpacity onPress={() => router.push('/vet-diagnosis/history')}>
              <Text style={styles.viewAll}>查看全部</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        {loading ? (
          <ActivityIndicator style={styles.loading} color="#22C55E" />
        ) : recent.length === 0 ? (
          <Text style={styles.emptyText}>暂无诊断记录，点击上方「开始诊断」试试</Text>
        ) : (
          recent.map((item) => (
            <TouchableOpacity
              key={`${item.kind}-${item.id}`}
              style={styles.diagnosisCard}
              onPress={() => router.push(item.route as any)}
            >
              {item.imageUrl ? (
                <Image
                  source={{ uri: assetUrl(item.imageUrl) }}
                  style={styles.thumb}
                  resizeMode="cover"
                />
              ) : (
                <View style={[styles.thumb, styles.thumbPlaceholder]}>
                  <Text style={styles.thumbPlaceholderText}>{KIND_ICON[item.kind]}</Text>
                </View>
              )}
              <View style={styles.diagnosisMain}>
                <Text style={styles.diseaseName} numberOfLines={1}>
                  {item.title}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={styles.kindBadge}>{item.kindLabel}</Text>
                  <Text style={styles.diagnosisDate}>{formatDate(item.date)}</Text>
                </View>
              </View>
              <Text style={[styles.statusBadge, { color: item.badge.color }]}>{item.badge.text}</Text>
            </TouchableOpacity>
          ))
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { padding: 20, paddingTop: 60, backgroundColor: '#22C55E' },
  greeting: { fontSize: 24, fontWeight: 'bold', color: '#fff' },
  subGreeting: { fontSize: 14, color: '#e0ffe0', marginTop: 4 },
  quickActions: { padding: 16, gap: 12 },
  actionCard: { padding: 20, borderRadius: 12, backgroundColor: '#fff', elevation: 2 },
  primaryAction: { backgroundColor: '#22C55E' },
  actionTitle: { fontSize: 18, fontWeight: 'bold', color: '#fff' },
  actionDesc: { fontSize: 12, color: '#e0ffe0', marginTop: 4 },
  secondaryActionTitle: { color: '#111' },
  secondaryActionDesc: { color: '#666' },
  section: { padding: 16 },
  followupReminder: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFBEB',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#F59E0B',
    padding: 14,
    marginHorizontal: 16,
    marginTop: 4,
    gap: 10,
  },
  followupReminderIcon: { fontSize: 22 },
  followupReminderTitle: { fontSize: 14, fontWeight: 'bold', color: '#92400E' },
  followupReminderDesc: { fontSize: 12, color: '#B45309', marginTop: 2 },
  followupReminderArrow: { fontSize: 22, color: '#F59E0B', fontWeight: 'bold' },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: 'bold' },
  viewAll: { fontSize: 13, color: '#22C55E', fontWeight: '600' },
  emptyText: { color: '#999', textAlign: 'center', padding: 20 },
  loading: { marginTop: 20 },
  diagnosisCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#fff',
    marginBottom: 10,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: 8,
    backgroundColor: '#f0f0f0',
    marginRight: 12,
  },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center' },
  thumbPlaceholderText: { fontSize: 24 },
  diagnosisMain: { flex: 1, marginRight: 12 },
  diseaseName: { fontSize: 16, fontWeight: '600', color: '#111' },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
  kindBadge: {
    fontSize: 11,
    color: '#16a34a',
    fontWeight: '600',
    backgroundColor: '#ecfdf5',
    borderWidth: 1,
    borderColor: '#a7f3d0',
    borderRadius: 6,
    paddingHorizontal: 5,
    paddingVertical: 1,
    overflow: 'hidden',
  },
  diagnosisDate: { fontSize: 12, color: '#999' },
  statusBadge: { fontSize: 13, fontWeight: 'bold' },
});
