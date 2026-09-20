import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  FlatList,
  Image,
  Alert,
  ActivityIndicator,
  SafeAreaView,
} from 'react-native';
import * as MediaLibrary from 'expo-media-library';
import { Ionicons } from '@expo/vector-icons';

/**
 * 自研相册多选器：不依赖系统相册选择器的多选能力（老手机/OEM ROM 常只支持单选），
 * 直接读取系统媒体库并渲染网格，支持全机型多选。
 */
export default function MultiPhotoPicker(props: {
  visible: boolean;
  onClose: () => void;
  /** 返回本次新选中的 uri 列表（不含已选） */
  onConfirm: (uris: string[]) => void;
  /** 本次还可选的最大张数（总上限 - 已选） */
  max: number;
  title?: string;
}) {
  const { visible, onClose, onConfirm, max, title = '选择照片' } = props;

  const [assets, setAssets] = useState<MediaLibrary.Asset[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [endCursor, setEndCursor] = useState<string | undefined>(undefined);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [perm, setPerm] = useState<'idle' | 'granted' | 'denied'>('idle');
  const loadingRef = useRef(false);

  const load = useCallback(
    async (reset: boolean) => {
      if (loadingRef.current) return;
      loadingRef.current = true;
      setLoading(true);
      try {
        const res = await MediaLibrary.getAssetsAsync({
          first: 60,
          after: reset ? undefined : endCursor,
          sortBy: [['creationTime', false]],
          mediaType: 'photo',
        });
        setAssets((prev) => (reset ? res.assets : [...prev, ...res.assets]));
        setEndCursor(res.endCursor);
        setHasNext(res.hasNextPage);
      } catch (e) {
        Alert.alert('加载失败', e instanceof Error ? e.message : '无法读取相册');
      } finally {
        loadingRef.current = false;
        setLoading(false);
      }
    },
    [endCursor],
  );

  const requestPerm = useCallback(async () => {
    setPerm('idle');
    const res = await MediaLibrary.requestPermissionsAsync();
    if (!res.granted) {
      setPerm('denied');
      return false;
    }
    setPerm('granted');
    return true;
  }, []);

  useEffect(() => {
    if (!visible) return;
    setSelected([]);
    setAssets([]);
    setEndCursor(undefined);
    setHasNext(false);
    (async () => {
      const ok = await requestPerm();
      if (ok) load(true);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, requestPerm]);

  const toggle = (uri: string) => {
    setSelected((prev) => {
      if (prev.includes(uri)) return prev.filter((u) => u !== uri);
      if (prev.length >= max) {
        Alert.alert('数量上限', `最多选择 ${max} 张照片`);
        return prev;
      }
      return [...prev, uri];
    });
  };

  const confirm = () => {
    onConfirm(selected);
    onClose();
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.safe}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose} style={styles.headerBtn}>
            <Text style={styles.headerBtnText}>取消</Text>
          </TouchableOpacity>
          <Text style={styles.title}>
            {title}
            {selected.length > 0 ? `（已选 ${selected.length}/${max}）` : `（最多 ${max} 张）`}
          </Text>
          <TouchableOpacity
            onPress={confirm}
            style={[styles.headerBtn, selected.length > 0 && styles.headerBtnActive]}
          >
            <Text
              style={[
                styles.headerBtnText,
                selected.length > 0 && styles.headerBtnTextActive,
              ]}
            >
              确定
            </Text>
          </TouchableOpacity>
        </View>

        {perm === 'denied' ? (
          <View style={styles.empty}>
            <Ionicons name="images-outline" size={56} color="#cbd5e1" />
            <Text style={styles.emptyText}>未获得相册访问权限</Text>
            <TouchableOpacity style={styles.permBtn} onPress={() => { void requestPerm().then((ok) => { if (ok) load(true); }); }}>
              <Text style={styles.permBtnText}>去授权</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            data={assets}
            keyExtractor={(item) => item.id}
            numColumns={3}
            contentContainerStyle={styles.grid}
            onEndReachedThreshold={0.5}
            onEndReached={() => {
              if (hasNext && !loadingRef.current) load(false);
            }}
            ListEmptyComponent={
              loading ? (
                <View style={styles.loadingWrap}>
                  <ActivityIndicator color="#22C55E" />
                  <Text style={styles.emptyText}>正在读取相册…</Text>
                </View>
              ) : (
                <View style={styles.empty}>
                  <Ionicons name="images-outline" size={56} color="#cbd5e1" />
                  <Text style={styles.emptyText}>相册中暂无照片</Text>
                </View>
              )
            }
            ListFooterComponent={
              loading && assets.length > 0 ? (
                <ActivityIndicator style={{ marginVertical: 16 }} color="#22C55E" />
              ) : null
            }
            renderItem={({ item }) => {
              const idx = selected.indexOf(item.uri);
              const active = idx >= 0;
              return (
                <TouchableOpacity
                  style={styles.cell}
                  activeOpacity={0.8}
                  onPress={() => toggle(item.uri)}
                >
                  <Image source={{ uri: item.uri }} style={styles.thumb} resizeMode="cover" />
                  {active ? (
                    <View style={styles.check}>
                      <Text style={styles.checkText}>{idx + 1}</Text>
                    </View>
                  ) : (
                    <View style={styles.checkEmpty} />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#fff' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    height: 52,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#e5e7eb',
  },
  headerBtn: { paddingHorizontal: 8, paddingVertical: 6, minWidth: 52, alignItems: 'center' },
  headerBtnActive: { backgroundColor: '#22C55E', borderRadius: 6 },
  headerBtnText: { fontSize: 16, color: '#6b7280' },
  headerBtnTextActive: { color: '#fff', fontWeight: '600' },
  title: { fontSize: 15, color: '#111827', fontWeight: '500', flex: 1, textAlign: 'center' },
  grid: { padding: 2 },
  cell: {
    flex: 1 / 3,
    aspectRatio: 1,
    margin: 2,
    borderRadius: 4,
    overflow: 'hidden',
    backgroundColor: '#f3f4f6',
  },
  thumb: { width: '100%', height: '100%' },
  check: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#22C55E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  checkEmpty: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  empty: { alignItems: 'center', justifyContent: 'center', paddingTop: 120 },
  loadingWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 120 },
  emptyText: { marginTop: 12, color: '#9ca3af', fontSize: 14 },
  permBtn: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 10,
    backgroundColor: '#22C55E',
    borderRadius: 8,
  },
  permBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
});
