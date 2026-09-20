import { create } from 'zustand';
import * as SecureStore from 'expo-secure-store';
import { authApi } from '../api/auth';
import { User, MainRole, SubRole } from '@qinkang/types';
import { api, ApiError } from '../api/client';

interface AuthState {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  isHydrated: boolean;
  hydrate: () => Promise<void>;
  login: (phone: string, password: string) => Promise<void>;
  register: (
    username: string,
    phone: string,
    password: string,
    role?: MainRole,
    subRole?: SubRole | null,
  ) => Promise<void>;
  enterExperience: (role: MainRole, subRole: SubRole) => void;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  refreshSession: () => Promise<void>;
}

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: null,
  isLoading: false,
  isHydrated: false,

  hydrate: async () => {
    try {
      const token = await SecureStore.getItemAsync(TOKEN_KEY);
      if (!token) {
        set({ isHydrated: true });
        return;
      }

      api.setToken(token);
      set({ token, isHydrated: true });

      // 后台校验用户信息：失败不清 token（瞬时网络抖动不应导致掉线）。
      // 若为 401，客户端会自动触发刷新；网络错误则保留登录态以支持离线使用。
      try {
        const user = await authApi.getMe();
        set({ user });
      } catch {
        // ignore —— 保持 token，user 后续可通过 refreshSession 补回
      }
    } catch {
      set({ isHydrated: true });
    }
  },

  login: async (phone: string, password: string) => {
    set({ isLoading: true });
    try {
      const res = await authApi.login({ phone, password });
      await SecureStore.setItemAsync(TOKEN_KEY, res.token);
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, res.refreshToken);
      api.setToken(res.token);
      set({ user: res.user, token: res.token });
    } finally {
      set({ isLoading: false });
    }
  },

  register: async (
    username: string,
    phone: string,
    password: string,
    role?: MainRole,
    subRole?: SubRole | null,
  ) => {
    set({ isLoading: true });
    try {
      const res = await authApi.register({ username, phone, password, role, subRole });
      await SecureStore.setItemAsync(TOKEN_KEY, res.token);
      await SecureStore.setItemAsync(REFRESH_TOKEN_KEY, res.refreshToken);
      api.setToken(res.token);
      set({ user: res.user, token: res.token });
    } finally {
      set({ isLoading: false });
    }
  },

  enterExperience: (role: MainRole, subRole: SubRole) => {
    const now = new Date().toISOString();
    const guest: User = {
      id: 'guest',
      username: '体验用户',
      phone: '',
      role,
      subRole,
      createdAt: now,
      updatedAt: now,
    };
    // 本地体验模式：不写 SecureStore、不设 API token，会话结束即失效
    set({ user: guest, token: 'guest' });
  },

  logout: async () => {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
    await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
    api.clearToken();
    set({ user: null, token: null });
  },

  refreshUser: async () => {
    try {
      const user = await authApi.getMe();
      set({ user });
    } catch {
      // Token expired: try refresh before giving up
      const refreshed = await tryRefreshAccessToken();
      if (!refreshed) {
        api.clearToken();
        set({ user: null, token: null });
      }
    }
  },

  // App 从后台切回前台时调用：续期 token + 补回用户信息
  refreshSession: async () => {
    const token = get().token;
    if (!token) return;
    await tryRefreshAccessToken();
    try {
      const user = await authApi.getMe();
      set({ user });
    } catch {
      // 保持现状（离线时 token 仍在，user 可为 null）
    }
  },
}));

// —— 刷新逻辑：成功返回新 token；刷新令牌无效(401)则清除登录态；网络错误则保留 ——
async function tryRefreshAccessToken(): Promise<string | null> {
  try {
    const rt = await SecureStore.getItemAsync(REFRESH_TOKEN_KEY);
    if (!rt) return null;
    const res = await authApi.refreshToken(rt);
    await SecureStore.setItemAsync(TOKEN_KEY, res.token);
    api.setToken(res.token);
    useAuthStore.setState({
      token: res.token,
      user: res.user ?? useAuthStore.getState().user,
    });
    return res.token;
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      // 刷新令牌已失效，清除登录态
      await SecureStore.deleteItemAsync(TOKEN_KEY);
      await SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY);
      api.clearToken();
      useAuthStore.setState({ token: null, user: null });
    }
    // 网络错误：保留登录态（离线可用），返回 null 表示本次未续期
    return null;
  }
}

// 注册到客户端：遇到 401 时自动刷新并重试一次
api.setRefreshHandler(tryRefreshAccessToken);
