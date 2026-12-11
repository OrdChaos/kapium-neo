/**
 * rform 评论适配层统一出口。
 *
 * 该目录只负责通信、身份、表单解析和 DTO → UI 模型映射；
 * React 组件不直接调用 rform API。
 */
import { rformConfig } from '@/config/rform';
import { RformClient, type RformClientOptions } from './client';
import { loadStoredAdminToken } from './auth';
import { getSubmitterToken } from './submitter';

export { rformConfig, commentUiConfig } from '@/config/rform';
export * from './types';
export * from './client';
export * from './submitter';
export * from './adapter';
export * from './forms';
export * from './comments';
export * from './emoticons';
export * from './auth';

/** 创建带本地管理员/访客凭证的客户端 */
export function createRformClient(options: RformClientOptions = {}): RformClient {
  const client = new RformClient(options);

  if (!client.hasToken) {
    const token = loadStoredAdminToken();
    if (token) client.setToken(token);
  }

  if (!client.hasSubmitterToken) {
    const submitter = getSubmitterToken(client.apiBase);
    if (submitter) client.setSubmitterToken(submitter);
  }

  return client;
}

/** 生成并保存新的访客凭证（首次提交评论前调用） */
export function ensureSubmitterToken(client: RformClient): string | null {
  const token = getSubmitterToken(client.apiBase, true);
  if (token) client.setSubmitterToken(token);
  return token;
}

export { rformConfig as config };
