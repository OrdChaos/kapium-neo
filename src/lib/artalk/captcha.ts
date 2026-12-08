/**
 * Artalk 验证码 API
 *
 * 覆盖：获取验证码、验证、状态查询。
 */
import type { ArtalkClient } from './client';
import type { CaptchaGetResponse, CaptchaStatusResponse, CaptchaVerifyParams } from './types';

/** 获取验证码（返回 base64 图片或 HTML 页面） */
export function getCaptcha(c: ArtalkClient): Promise<CaptchaGetResponse> {
  return c.get('/captcha');
}

/** 校验验证码 */
export function verifyCaptcha(c: ArtalkClient, data: CaptchaVerifyParams): Promise<unknown> {
  return c.post('/captcha/verify', data);
}

/**
 * 验证码状态缓存。
 *
 * 回复表单是点击后才展开的；如果每次展开都等一次 /captcha/status，
 * 加载环必然比 300ms 的展开动画慢。这里缓存最近一次结果，让表单打开时
 * 能立即拿到状态；提交后通过 force 刷新，避免状态过期。
 */
let statusCache: { isPass: boolean; at: number } | null = null;
const STATUS_TTL = 15_000;

export function clearCaptchaStatusCache() {
  statusCache = null;
}

/** 获取当前用户的验证码通过状态（默认命中 15s 缓存，force 时强制刷新） */
export function getCaptchaStatus(
  c: ArtalkClient,
  options: { force?: boolean } = {},
): Promise<CaptchaStatusResponse> {
  if (!options.force && statusCache && Date.now() - statusCache.at < STATUS_TTL) {
    return Promise.resolve({ is_pass: statusCache.isPass });
  }

  return c.get<CaptchaStatusResponse>('/captcha/status').then((res) => {
    statusCache = { isPass: res.is_pass, at: Date.now() };
    return res;
  });
}
