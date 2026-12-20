import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert } from 'react-native';
import { api } from '../api/client';

/**
 * V5.2-B 数据导出：拉取 CSV（带鉴权）→ 写入本地缓存 → 系统分享（微信/钉钉/另存均可）。
 * entity 见 API export 模块：diagnoses / immunizations / epidemic-records / orders / daily-records / followup-records
 */
export async function exportCsv(entity: string, filename: string): Promise<void> {
  const csv = await api.getText(`/export/${entity}`);
  const path = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(path, csv, {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(path, {
      mimeType: 'text/csv',
      dialogTitle: '导出数据',
      UTI: 'public.comma-separated-values-text',
    });
  } else {
    Alert.alert('已导出', `文件已保存：${path}`);
  }
}
