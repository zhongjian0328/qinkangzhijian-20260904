import { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { knowledgeApi, ChapterDetail } from '../../src/api/knowledge';
import { assetUrl } from '../../src/api/client';
import Markdown from '../../src/components/Markdown';

export default function KnowledgeChapterScreen() {
  const router = useRouter();
  const { id, title } = useLocalSearchParams<{ id: string; title: string }>();
  const [chapter, setChapter] = useState<ChapterDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    knowledgeApi
      .chapter(id)
      .then(setChapter)
      .catch((e) => setError(e instanceof Error ? e.message : '加载失败'))
      .finally(() => setLoading(false));
  }, [id]);

  const images = (chapter?.figures ?? []).flatMap((f) =>
    (f.images ?? []).filter((img) => img.image).map((img) => ({ ...img, figureTitle: f.title })),
  );

  // 先文字后图片；若正文存在「病理变化」章节，则把图谱插图放到该章节之后（图文对应）
  const rawText = (chapter?.text ?? '').replace(/^#\s+[^\n]*\s*\n?/, '').trim();
  let bodyBefore = rawText;
  let bodyAfter = '';
  if (rawText) {
    const m = rawText.match(/## (?:病理变化|症状与病理变化)/);
    if (m && m.index !== undefined) {
      const next = rawText.indexOf('\n## ', m.index + 3);
      const end = next >= 0 ? next : rawText.length;
      bodyBefore = rawText.slice(0, end);
      bodyAfter = rawText.slice(end);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#111" />
        </TouchableOpacity>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {title || chapter?.title || '知识详情'}
        </Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <ActivityIndicator style={styles.loading} color="#22C55E" />
        ) : error ? (
          <Text style={styles.error}>{error}</Text>
        ) : chapter ? (
          <>
            <Text style={styles.title}>{chapter.title}</Text>

            <Markdown>{bodyBefore}</Markdown>

            {images.length > 0 ? (
              <View style={styles.figuresCard}>
                <Text style={styles.figuresLabel}>图谱诊断要点（图文）</Text>
                {images.map((img, i) => (
                  <View key={i} style={styles.figureItem}>
                    <Image
                      source={{ uri: assetUrl(img.image!) }}
                      style={styles.image}
                      resizeMode="contain"
                    />
                    <Text style={styles.caption}>{img.caption}</Text>
                  </View>
                ))}
              </View>
            ) : null}

            {bodyAfter ? <Markdown>{bodyAfter}</Markdown> : null}
          </>
        ) : null}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 52,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: '#fff',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#eee',
  },
  backBtn: { padding: 4, marginRight: 8 },
  headerTitle: { flex: 1, fontSize: 17, fontWeight: 'bold', color: '#111' },
  headerSpacer: { width: 30 },
  content: { padding: 20, paddingBottom: 40 },
  loading: { marginTop: 40 },
  error: { color: '#EF4444', textAlign: 'center', marginTop: 40 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#111', marginBottom: 16 },
  figuresCard: {
    backgroundColor: '#ECFDF5',
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#22C55E',
  },
  figuresLabel: { fontSize: 14, fontWeight: 'bold', color: '#16A34A', marginBottom: 10 },
  figureItem: { marginBottom: 16 },
  image: {
    width: '100%',
    height: 200,
    borderRadius: 8,
    backgroundColor: '#fff',
    marginBottom: 8,
  },
  caption: { fontSize: 13, color: '#334155', lineHeight: 20 },
});
