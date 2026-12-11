/**
 * 页面 → rform 表单的解析与元数据缓存。
 *
 * 对应文档中的：
 *   GET /api/form-groups/{group}/forms/{key}
 *   GET /api/forms/{slug}
 */
import { rformConfig } from '@/config/rform';
import { isFormNotFound, type RformClient } from './client';
import { pageKeyToFormKey } from './adapter';
import type { RformFormLookupResponse, RformFormMeta, RformFormRef } from './types';

/** 当前页面没有预建/启用评论表单 */
export class RformFormNotFoundError extends Error {
  constructor(pageKey: string) {
    super(`rform 中找不到页面表单: ${pageKey}`);
    this.name = 'RformFormNotFoundError';
  }
}

const formCache = new Map<string, Promise<RformFormRef>>();
const metaCache = new Map<string, Promise<RformFormMeta>>();

function cacheKey(client: RformClient, ...parts: string[]): string {
  return [client.apiBase, rformConfig.groupSlug, ...parts].join('|');
}

/** 清除表单查找/元数据缓存（配置更新或测试时使用） */
export function clearFormCache(): void {
  formCache.clear();
  metaCache.clear();
}

/** 按页面路径查找该页面的 rform 表单，不自动建表 */
export async function resolveForm(client: RformClient, pageKey: string): Promise<RformFormRef> {
  const formKey = pageKeyToFormKey(pageKey);
  if (!formKey) throw new RformFormNotFoundError(pageKey);

  const key = cacheKey(client, 'form', formKey);
  const cached = formCache.get(key);
  if (cached) return cached;

  const promise = client
    .get<RformFormLookupResponse>(
      `/api/form-groups/${encodeURIComponent(rformConfig.groupSlug)}/forms/${encodeURIComponent(formKey)}`,
    )
    .then((res) => {
      if (!res.form?.slug) throw new Error('rform 表单响应缺少 slug');
      return res.form;
    })
    .catch((error) => {
      if (isFormNotFound(error)) throw new RformFormNotFoundError(pageKey);
      throw error;
    });

  formCache.set(key, promise);
  promise.catch(() => formCache.delete(key));
  return promise;
}

/** 获取表单详情（含 Cap challenge），按 slug 缓存 */
export async function getFormMeta(client: RformClient, slug: string): Promise<RformFormMeta> {
  const key = cacheKey(client, 'meta', slug);
  const cached = metaCache.get(key);
  if (cached) return cached;

  const promise = client
    .get<RformFormMeta>(`/api/forms/${encodeURIComponent(slug)}`)
    .then((res) => {
      if (!res.slug) throw new Error('rform 表单详情响应缺少 slug');
      return res;
    });

  metaCache.set(key, promise);
  promise.catch(() => metaCache.delete(key));
  return promise;
}

/** 解析页面并拿到表单详情 */
export async function resolveFormMeta(
  client: RformClient,
  pageKey: string,
): Promise<{ form: RformFormRef; meta: RformFormMeta }> {
  const form = await resolveForm(client, pageKey);
  const meta = await getFormMeta(client, form.slug);
  return { form, meta };
}
