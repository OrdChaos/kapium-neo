/**
 * 匿名访客凭证（X-Submitter-Token）。
 *
 * 与 rform 约定一致：64 位小写十六进制，浏览器生成并持久化，
 * 服务端只保存 SHA-256。管理员登录时不要发送。
 */
import { rformConfig } from '@/config/rform';

const VALID = /^[a-f0-9]{64}$/;
const memory = new Map<string, string>();

function originOf(apiBase: string): string {
  try {
    return new URL(apiBase).origin;
  } catch {
    return apiBase;
  }
}

function storageKey(apiBase: string): string {
  return `${rformConfig.submitterStoragePrefix}:${originOf(apiBase)}`;
}

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null;
  } catch {
    return null;
  }
}

function randomToken(): string | null {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.getRandomValues) return null;

  const bytes = cryptoObj.getRandomValues(new Uint8Array(32));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** 读取已有凭证；create=true 时没有则生成 */
export function getSubmitterToken(apiBase: string, create = false): string | null {
  const key = storageKey(apiBase);
  if (memory.has(key)) return memory.get(key) ?? null;

  try {
    const stored = storage()?.getItem(key);
    if (stored && VALID.test(stored)) {
      memory.set(key, stored);
      return stored;
    }
  } catch {
    // 隐私模式等场景无法读取，当前页面仍可继续。
  }

  if (!create) return null;

  const token = randomToken();
  if (!token) return null;

  memory.set(key, token);
  try {
    storage()?.setItem(key, token);
  } catch {
    // 无法持久化时仍可使用当前页面会话。
  }
  return token;
}

export function clearSubmitterToken(apiBase: string): void {
  const key = storageKey(apiBase);
  memory.delete(key);
  try {
    storage()?.removeItem(key);
  } catch {}
}
