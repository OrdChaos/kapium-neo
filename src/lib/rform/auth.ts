/**
 * rform 管理员认证。
 *
 * 登录换取的 rform_tok_* 只绑定一个表单组；会话恢复和登出都走公开 auth API。
 */
import { rformConfig } from '@/config/rform';
import { RformApiError, type RformClient } from './client';
import type { RformAuthConfig, RformAuthStatus, RformAuthTokenResponse } from './types';

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

export function loadStoredAdminToken(): string | null {
  try {
    const token = storage()?.getItem(rformConfig.adminTokenStorageKey);
    return token?.trim() || null;
  } catch {
    return null;
  }
}

export function saveAdminToken(token: string): void {
  try {
    storage()?.setItem(rformConfig.adminTokenStorageKey, token.trim());
  } catch {}
}

export function clearAdminToken(): void {
  try {
    storage()?.removeItem(rformConfig.adminTokenStorageKey);
  } catch {}
}

/** 管理员登录配置（是否开启 Cap、Cap sitekey/endpoint） */
export function getAuthConfig(client: RformClient): Promise<RformAuthConfig> {
  return client.get<RformAuthConfig>('/api/auth/config');
}

export interface LoginInput {
  email: string;
  password: string;
  capToken?: string;
  group?: string;
}

/** 邮箱/密码登录，成功后自动保存 token 并注入 client */
export async function login(
  client: RformClient,
  input: LoginInput,
): Promise<RformAuthTokenResponse> {
  const body: Record<string, string> = {
    email: input.email,
    password: input.password,
    group: input.group ?? rformConfig.groupSlug,
  };
  if (input.capToken) body.cap_token = input.capToken;

  const res = await client.post<RformAuthTokenResponse>('/api/auth/token', body);
  if (!res.token) throw new Error('rform 登录响应缺少 token');

  client.setToken(res.token);
  saveAdminToken(res.token);
  return res;
}

/** 校验当前 Bearer token 是否有效且覆盖评论表单组 */
export function getAuthStatus(
  client: RformClient,
  group = rformConfig.groupSlug,
): Promise<RformAuthStatus> {
  return client.get<RformAuthStatus>(
    '/api/auth/status',
    { group },
    client.hasToken ? 'bearer' : 'none',
  );
}

/**
 * 从 localStorage 恢复管理员会话。
 *
 * - token 有效且 in_scope：保留；
 * - 401/403：清除；
 * - 网络异常：不清除，交给调用方决定是否重试。
 */
export async function restoreAdminSession(
  client: RformClient,
  group = rformConfig.groupSlug,
): Promise<RformAuthStatus | null> {
  const token = loadStoredAdminToken();
  if (!token) return null;

  client.setToken(token);
  try {
    const status = await getAuthStatus(client, group);
    if (status.authenticated && status.in_scope !== false) return status;
    client.setToken('');
    clearAdminToken();
    return null;
  } catch (error) {
    if (error instanceof RformApiError && (error.status === 401 || error.status === 403)) {
      client.setToken('');
      clearAdminToken();
      return null;
    }
    throw error;
  }
}

/** 主动登出：先吊销服务端 token，再清理本地；网络失败也清理本地 */
export async function logout(client: RformClient): Promise<void> {
  try {
    if (client.hasToken) {
      await client.post('/api/auth/logout', undefined, 'bearer');
    }
  } catch {
    // 服务端吊销失败不应阻塞本地退出
  } finally {
    client.setToken('');
    clearAdminToken();
  }
}
