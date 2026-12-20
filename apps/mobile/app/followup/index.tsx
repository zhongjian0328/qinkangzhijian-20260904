import { useCallback, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { FollowUpTask, VetFollowUpTask } from '@qinkang/types';
import { followupApi } from '../../src/api/followup';
import { exportCsv } from '../../src/utils/exportCsv';
import { useAuthStore } from '../../src/store/auth';

const SOURCE_LABEL: Record<string, string> = {
  vet_case: 'AI诊断',
  diagnosis: '图片诊断',
  consult: 'AI问诊',
};

const CONDITION_META: Record<string, { label: string; color: string }> = {
  痊愈: { label: '痊愈', color: '#22C55E' },
  好转: { label: '好转', color: '#0EA5A4' },
  稳定: { label: '稳定', color: '#F59E0B' },
  加重: { label: '加重', color: '#EF4444' },
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function FollowupListScreen() {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const isVet = ['vet', 'technician'].includes(user?.role ?? '');
  const [tab, setTab] = useState<'pending' | 'completed' | 'vet'>('pending');
  const [tasks, setTasks] = useState<FollowUpTask[]>([]);
  const [vetTasks, setVetTasks] = useState<VetFollowUpTask[]>([]);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  // V5.2-B 导出回访数据 CSV（系统分享）
  const doExport = async () => {
    setExporting(true);
    try {
      await exportCsv('followup-records', 'followup-records.csv');
    } catch (e) {
      Alert.alert('导出失败', e instanceof Error ? e.message : '请重试');
    } finally {
      setExporting(false);
    }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (tab === 'vet') {
        setVetTasks(await followupApi.vetTasks());
      } else {
        setTasks(await followupApi.list({ status: tab }));
      }
    } catch {
      setTasks([]);
      setVetTasks([]);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.back}>‹ 返回</Text>
        </TouchableOpacity>
        <View style={styles.titleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>回访中心</Text>
            <Text style={styles.subtitle}>诊疗后第 1/3/7 日回访，跟踪病情转归</Text>
          </View>
          <TouchableOpacity
            style={[styles.exportBtn, exporting && { opacity: 0.6 }]}
            onPress={doExport}
            disabled={exporting}
          >
            {exporting ? (
              <ActivityIndicator size="small" color="#22C55E" />
            ) : (
              <Text style={styles.exportBtnText}>导出 CSV</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.tabRow}>
        {(['pending', 'completed'] as const).map((t) => (
          <TouchableOpacity
            key={t}
            style={[styles.tabBtn, tab === t && styles.tabBtnActive]}
            onPress={() => setTab(t)}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'pending' ? '待回访' : '已完成'}
            </Text>
          </TouchableOpacity>
        ))}
        {isVet ? (
          <TouchableOpacity
            style={[styles.tabBtn, tab === 'vet' && styles.tabBtnActive]}
            onPress={() => setTab('vet')}
          >
            <Text style={[styles.tabText, tab === 'vet' && styles.tabTextActive]}>
              客户回访
            </Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color="#22C55E" />
      ) : tab === 'vet' ? (
        <FlatList
          data={vetTasks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              暂无客户回访任务。在「客户管理」中添加养殖户手机号后，其诊断回访会自动出现在这里，你可代为填写。
            </Text>
          }
          renderItem={({ item }) => {
            const condition = item.record?.flockCondition
              ? CONDITION_META[item.record.flockCondition]
              : null;
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push(`/followup/${item.id}`)}
              >
                <View style={styles.cardMain}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.disease} numberOfLines={1}>
                      {item.disease || '病情回访'}
                    </Text>
                    <Text style={styles.sourceBadge}>{SOURCE_LABEL[item.sourceType] ?? '诊断'}</Text>
                  </View>
                  <Text style={styles.meta}>
                    客户：{item.ownerName || item.ownerPhone} · 第 {item.dayOffset} 日回访
                  </Text>
                  <Text style={styles.meta}>计划 {formatDate(item.scheduledAt)}</Text>
                </View>
                <View style={styles.cardSide}>
                  {item.status === 'completed' ? (
                    <View style={[styles.badge, { backgroundColor: condition?.color ?? '#9CA3AF' }]}>
                      <Text style={styles.badgeText}>{condition?.label ?? '已完成'}</Text>
                    </View>
                  ) : item.overdue ? (
                    <View style={[styles.badge, { backgroundColor: '#EF4444' }]}>
                      <Text style={styles.badgeText}>已逾期</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, { backgroundColor: '#F59E0B' }]}>
                      <Text style={styles.badgeText}>待回访</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      ) : (
        <FlatList
          data={tasks}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'pending'
                ? '暂无待回访任务。完成一次 AI 诊断后会自动生成第 1/3/7 日回访。'
                : '暂无已完成的回访记录'}
            </Text>
          }
          renderItem={({ item }) => {
            const condition = item.record?.flockCondition
              ? CONDITION_META[item.record.flockCondition]
              : null;
            return (
              <TouchableOpacity
                style={styles.card}
                onPress={() => router.push(`/followup/${item.id}`)}
              >
                <View style={styles.cardMain}>
                  <View style={styles.cardTitleRow}>
                    <Text style={styles.disease} numberOfLines={1}>
                      {item.disease || '病情回访'}
                    </Text>
                    <Text style={styles.sourceBadge}>{SOURCE_LABEL[item.sourceType] ?? '诊断'}</Text>
                  </View>
                  <Text style={styles.meta}>
                    第 {item.dayOffset} 日回访 · 计划 {formatDate(item.scheduledAt)}
                  </Text>
                  {item.status === 'completed' && item.completedAt ? (
                    <Text style={styles.meta}>完成于 {formatDate(item.completedAt)}</Text>
                  ) : null}
                </View>
                <View style={styles.cardSide}>
                  {item.status === 'completed' ? (
                    condition ? (
                      <View style={[styles.badge, { backgroundColor: condition.color }]}>
                        <Text style={styles.badgeText}>{condition.label}</Text>
                      </View>
                    ) : (
                      <View style={[styles.badge, { backgroundColor: '#9CA3AF' }]}>
                        <Text style={styles.badgeText}>已完成</Text>
                      </View>
                    )
                  ) : item.overdue ? (
                    <View style={[styles.badge, { backgroundColor: '#EF4444' }]}>
                      <Text style={styles.badgeText}>已逾期</Text>
                    </View>
                  ) : (
                    <View style={[styles.badge, { backgroundColor: '#F59E0B' }]}>
                      <Text style={styles.badgeText}>待回访</Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: { padding: 20, paddingTop: 60, paddingBottom: 12 },
  back: { fontSize: 15, color: '#22C55E', marginBottom: 8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 24, fontWeight: 'bold', color: '#111' },
  subtitle: { fontSize: 12, color: '#888', marginTop: 4 },
  exportBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#22C55E',
    minWidth: 84,
    alignItems: 'center',
    justifyContent: 'center',
  },
  exportBtnText: { color: '#22C55E', fontSize: 13, fontWeight: '600' },
  tabRow: { flexDirection: 'row', paddingHorizontal: 20, gap: 10, marginBottom: 4 },
  tabBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#fff',
    alignItems: 'center',
  },
  tabBtnActive: { backgroundColor: '#22C55E' },
  tabText: { fontSize: 14, color: '#666', fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  list: { padding: 20, paddingTop: 12, paddingBottom: 40 },
  empty: { color: '#999', textAlign: 'center', marginTop: 40, lineHeight: 22 },
  card: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 10,
    alignItems: 'center',
  },
  cardMain: { flex: 1, marginRight: 12 },
  cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disease: { fontSize: 16, fontWeight: 'bold', color: '#111', flexShrink: 1 },
  sourceBadge: {
    fontSize: 11,
    color: '#166534',
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  meta: { fontSize: 12, color: '#888', marginTop: 6 },
  cardSide: { alignItems: 'flex-end' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: 'bold' },
});
