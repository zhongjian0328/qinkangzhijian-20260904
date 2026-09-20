import * as FileSystem from 'expo-file-system';
import type { VetCase } from '@qinkang/types';

// 离线规则引擎诊断结果的本地持久化：网络不可用/未登录时，仍能生成并查看诊断
const DIR = `${FileSystem.documentDirectory}offline-cases/`;

async function ensureDir(): Promise<void> {
  const info = await FileSystem.getInfoAsync(DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(DIR, { intermediates: true });
  }
}

function fileOf(id: string): string {
  return `${DIR}${id}.json`;
}

/** 生成本地离线病例 id（与服务端 id 命名空间区分） */
export function offlineId(): string {
  return `offline_${Date.now().toString(36)}`;
}

export const offlineCases = {
  async save(vc: VetCase): Promise<void> {
    await ensureDir();
    await FileSystem.writeAsStringAsync(fileOf(vc.id), JSON.stringify(vc));
  },

  async get(id: string): Promise<VetCase | null> {
    try {
      const data = await FileSystem.readAsStringAsync(fileOf(id));
      return JSON.parse(data) as VetCase;
    } catch {
      return null;
    }
  },

  async list(): Promise<VetCase[]> {
    try {
      await ensureDir();
      const names = await FileSystem.readDirectoryAsync(DIR);
      const cases: VetCase[] = [];
      for (const n of names) {
        if (!n.endsWith('.json')) continue;
        try {
          const data = await FileSystem.readAsStringAsync(`${DIR}${n}`);
          cases.push(JSON.parse(data) as VetCase);
        } catch {
          // 跳过损坏文件
        }
      }
      cases.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
      return cases;
    } catch {
      return [];
    }
  },

  async remove(id: string): Promise<void> {
    try {
      await FileSystem.deleteAsync(fileOf(id), { idempotent: true });
    } catch {
      // ignore
    }
  },
};
