export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:3000';

/** 把后端返回的相对路径（如 /uploads/xxx.jpg）解析成完整可访问 URL */
export function assetUrl(path: string): string {
  if (!path) return path;
  if (/^(https?:|data:|file:|blob:)/i.test(path)) return path;
  return new URL(path, API_BASE_URL).toString();
}

/** 携带 HTTP 状态码的业务错误（用于区分 401 鉴权失败与网络错误） */
export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

type RefreshHandler = () => Promise<string | null>;

interface FetchOptions extends RequestInit {
  params?: Record<string, string>;
  timeoutMs?: number;
}

class ApiClient {
  private baseUrl: string;
  private token: string | null = null;
  private refreshHandler: RefreshHandler | null = null;
  private refreshPromise: Promise<string | null> | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  setToken(token: string) {
    this.token = token;
  }

  clearToken() {
    this.token = null;
  }

  /** 注册刷新回调：返回新 token，失败返回 null（由回调自行决定是否清除登录态） */
  setRefreshHandler(fn: RefreshHandler) {
    this.refreshHandler = fn;
  }

  private tryRefresh(): Promise<string | null> {
    const handler = this.refreshHandler;
    if (!handler) return Promise.resolve(null);
    // 单飞：并发多个 401 只触发一次刷新
    if (!this.refreshPromise) {
      this.refreshPromise = (async () => {
        try {
          const t = await handler();
          if (t) this.token = t;
          return t;
        } catch {
          return null;
        } finally {
          this.refreshPromise = null;
        }
      })();
    }
    return this.refreshPromise;
  }

  private normalizeNetworkError(e: unknown): Error {
    const err = e as any;
    if (err?.name === 'AbortError') {
      return new Error('请求超时，请检查网络后重试');
    }
    if (err instanceof TypeError || err?.message === 'Network request failed') {
      return new Error('网络连接失败，请检查网络后重试');
    }
    return err instanceof Error ? err : new Error('请求失败');
  }

  private async request<T>(path: string, options: FetchOptions = {}): Promise<T> {
    const { params, timeoutMs = 60000, ...init } = options;

    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }

    // 鉴权类端点不参与 401 自动刷新（避免登录/刷新接口自身递归）
    const isAuthPath = path.startsWith('/auth/');

    const doFetch = async (): Promise<Response> => {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        ...(init.headers as Record<string, string>),
      };
      if (this.token) {
        headers['Authorization'] = `Bearer ${this.token}`;
      }

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url.toString(), { ...init, headers, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };

    let response: Response;
    try {
      response = await doFetch();
    } catch (e) {
      throw this.normalizeNetworkError(e);
    }

    // 401 自动刷新并重试一次（token 过期场景，避免后台停留后掉线）
    if (response.status === 401 && !isAuthPath && this.refreshHandler) {
      const newToken = await this.tryRefresh();
      if (newToken) {
        try {
          response = await doFetch();
        } catch (e) {
          throw this.normalizeNetworkError(e);
        }
      }
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: '请求失败' }));
      throw new ApiError(error.message ?? '请求失败', response.status);
    }

    return response.json();
  }

  get<T>(path: string, options?: FetchOptions) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  /** 原始文本请求（CSV 导出等非 JSON 响应），复用鉴权与 401 刷新逻辑 */
  async getText(path: string, options?: FetchOptions): Promise<string> {
    const { params, timeoutMs = 60000 } = options ?? {};
    const url = new URL(`${this.baseUrl}${path}`);
    if (params) {
      Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
    }
    const doFetch = async (): Promise<Response> => {
      const headers: Record<string, string> = {};
      if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(url.toString(), { method: 'GET', headers, signal: controller.signal });
      } finally {
        clearTimeout(timer);
      }
    };
    let response: Response;
    try {
      response = await doFetch();
    } catch (e) {
      throw this.normalizeNetworkError(e);
    }
    if (response.status === 401 && this.refreshHandler) {
      const newToken = await this.tryRefresh();
      if (newToken) {
        try {
          response = await doFetch();
        } catch (e) {
          throw this.normalizeNetworkError(e);
        }
      }
    }
    if (!response.ok) {
      const error = await response.json().catch(() => ({ message: '请求失败' }));
      throw new ApiError(error.message ?? '请求失败', response.status);
    }
    return response.text();
  }

  post<T>(path: string, body?: object, options?: FetchOptions) {
    return this.request<T>(path, {
      ...options,
      method: 'POST',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  put<T>(path: string, body?: object, options?: FetchOptions) {
    return this.request<T>(path, {
      ...options,
      method: 'PUT',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  patch<T>(path: string, body?: object, options?: FetchOptions) {
    return this.request<T>(path, {
      ...options,
      method: 'PATCH',
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  delete<T>(path: string, options?: FetchOptions) {
    return this.request<T>(path, { ...options, method: 'DELETE' });
  }
}

export const api = new ApiClient(API_BASE_URL);
