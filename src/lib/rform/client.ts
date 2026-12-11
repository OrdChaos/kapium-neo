/**
 * rform HTTP 客户端。
 *
 * 负责 base URL、身份头、JSON 编解码和 rform 错误结构，不包含业务映射。
 */
import { rformConfig } from '@/config/rform';
import type { RformErrorPayload } from './types';

export type RformAuthMode = 'none' | 'auto' | 'bearer' | 'submitter';

export interface RformClientOptions {
  apiBase?: string;
  token?: string;
  submitterToken?: string;
}

export class RformApiError extends Error {
  readonly status: number;
  readonly code?: string;
  readonly field?: string;
  readonly needCaptcha: boolean;
  readonly payload: RformErrorPayload | null;

  constructor(status: number, payload: RformErrorPayload | null) {
    const message =
      payload?.error ||
      payload?.msg ||
      payload?.message ||
      payload?.code ||
      `rform request failed (HTTP ${status})`;
    super(message);
    this.name = 'RformApiError';
    this.status = status;
    this.code = typeof payload?.code === 'string' ? payload.code : undefined;
    this.field = typeof payload?.field === 'string' ? payload.field : undefined;
    this.needCaptcha = payload?.need_captcha === true;
    this.payload = payload;
  }
}

/** 判断是否是某个 rform 错误码 */
export function isRformError(error: unknown, code?: string): error is RformApiError {
  return error instanceof RformApiError && (code === undefined || error.code === code);
}

/** 是否是表单不存在（页面未预建/未启用） */
export function isFormNotFound(error: unknown): boolean {
  return error instanceof RformApiError && error.status === 404;
}

export class RformClient {
  readonly apiBase: string;
  private token: string;
  private submitterToken: string;

  constructor(options: RformClientOptions = {}) {
    this.apiBase = (options.apiBase ?? rformConfig.apiBase).replace(/\/+$/, '');
    this.token = options.token ?? '';
    this.submitterToken = options.submitterToken ?? '';
  }

  get hasToken(): boolean {
    return this.token.length > 0;
  }

  get hasSubmitterToken(): boolean {
    return this.submitterToken.length > 0;
  }

  getToken(): string {
    return this.token;
  }

  setToken(token: string): void {
    this.token = token.trim();
  }

  getSubmitterToken(): string {
    return this.submitterToken;
  }

  setSubmitterToken(token: string): void {
    this.submitterToken = token.trim();
  }

  url(path: string, params?: Record<string, unknown>): string {
    const url = new URL(`${this.apiBase}${path.startsWith('/') ? path : `/${path}`}`);
    if (params) {
      for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== '') {
          url.searchParams.set(key, String(value));
        }
      }
    }
    return url.toString();
  }

  private headers(auth: RformAuthMode, json: boolean): HeadersInit {
    const headers: Record<string, string> = {};
    if (json) headers['Content-Type'] = 'application/json';

    if (auth === 'bearer' || (auth === 'auto' && this.hasToken)) {
      if (this.hasToken) headers.Authorization = `Bearer ${this.token}`;
    } else if (auth === 'submitter' || (auth === 'auto' && this.hasSubmitterToken)) {
      if (this.hasSubmitterToken) headers['X-Submitter-Token'] = this.submitterToken;
    }

    return headers;
  }

  private async request<T>(
    method: 'GET' | 'POST',
    path: string,
    options: {
      params?: Record<string, unknown>;
      body?: unknown;
      auth?: RformAuthMode;
    } = {},
  ): Promise<T> {
    const auth = options.auth ?? 'none';
    const json = method === 'POST';

    const res = await fetch(this.url(path, options.params), {
      method,
      headers: this.headers(auth, json),
      body: json && options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });

    let payload: RformErrorPayload | null = null;
    const contentType = res.headers.get('content-type') ?? '';
    if (contentType.includes('application/json')) {
      payload = (await res.json().catch(() => null)) as RformErrorPayload | null;
    } else {
      await res.text().catch(() => '');
    }

    if (!res.ok) throw new RformApiError(res.status, payload);

    if (payload === null) {
      throw new RformApiError(res.status, {
        error: 'rform 返回了非 JSON 响应',
      });
    }

    return payload as T;
  }

  get<T>(path: string, params?: Record<string, unknown>, auth: RformAuthMode = 'none'): Promise<T> {
    return this.request<T>('GET', path, { params, auth });
  }

  post<T>(path: string, body?: unknown, auth: RformAuthMode = 'none'): Promise<T> {
    return this.request<T>('POST', path, { body, auth });
  }
}
