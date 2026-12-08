/**
 * 匿名访客凭证（对齐 Artalk 官方前端）
 *
 * 服务端只保存凭证的哈希，用于让同一浏览器看到自己「审核中」的评论。
 * 凭证为 64 位十六进制（32 字节），放在 localStorage，不随 URL 或日志传递。
 */
const memory = new Map<string, string>();
const VALID = /^[a-f0-9]{64}$/;

function storageKey(server: string): string {
  const url = new URL(server, window.location.href);
  return `ArtalkGuest:${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}

export function getGuestToken(server: string, create = false): string | undefined {
  const key = storageKey(server);

  if (memory.has(key)) return memory.get(key);

  try {
    const stored = window.localStorage.getItem(key);
    if (stored && VALID.test(stored)) {
      memory.set(key, stored);
      return stored;
    }
  } catch {
    // 隐私模式/第三方 iframe 可能禁用 localStorage，当前页面仍可继续。
  }

  if (!create || !window.crypto?.getRandomValues) return undefined;

  const bytes = window.crypto.getRandomValues(new Uint8Array(32));
  const token = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  memory.set(key, token);
  try {
    window.localStorage.setItem(key, token);
  } catch {
    // 无法持久化时仍可在当前页面使用。
  }
  return token;
}
