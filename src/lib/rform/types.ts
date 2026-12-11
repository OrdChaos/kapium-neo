/**
 * rform 公开 API 的 DTO。
 *
 * 这些类型只存在于通信/适配层；评论 UI 不应直接依赖。
 */

export interface RformFormRef {
  id: string;
  key: string;
  slug: string;
  name: string;
  description: string | null;
}

export interface RformFormLookupResponse {
  ok: true;
  form: RformFormRef;
}

export interface RformStatus {
  key: string;
  label: string;
  public_read: boolean;
  author_read?: boolean;
  admin_read?: boolean;
  webhook_read?: boolean;
  builtin?: boolean;
}

export interface RformFieldSchema {
  name: string;
  label: string;
  type: string;
  required?: boolean;
  max_length?: number;
  admin_only?: boolean;
  public?: boolean;
  sanitize_profile?: string;
  options?: unknown[];
  [key: string]: unknown;
}

export interface RformChallenge {
  provider: string;
  available: boolean;
  sitekey: string;
  endpoint: string;
}

export interface RformFormMeta {
  ok: true;
  slug: string;
  name: string;
  description: string | null;
  schema: { fields: RformFieldSchema[] };
  public_results: boolean;
  statuses: RformStatus[];
  challenge: RformChallenge;
}

export interface RformResultFields {
  nick?: string;
  email?: string;
  email_encrypted?: string;
  link?: string;
  content?: string;
  root_id?: string;
  reply_to_id?: string;
  ua?: string;
  is_admin?: boolean;
  badge_name?: string;
  ip_region?: string;
  [key: string]: unknown;
}

export interface RformResultItem {
  id: string;
  created_at: string;
  status: string;
  status_label: string;
  fields: RformResultFields;
}

export interface RformPagination {
  page: number;
  page_size: number;
  total_pages: number;
  total_count: number;
}

export interface RformResultsResponse {
  ok: true;
  form?: RformFormRef;
  authenticated?: boolean;
  restricted_fields?: boolean;
  statuses: RformStatus[];
  results: RformResultItem[];
  pagination: RformPagination | null;
  next_cursor: string | null;
  has_more: boolean;
}

export interface RformMineResponse {
  ok: true;
  submissions: RformResultItem[];
  pagination: RformPagination | null;
  next_cursor: string | null;
  has_more: boolean;
}

export interface RformSubmitPayload {
  nick: string;
  email: string;
  link: string;
  content: string;
  root_id: string;
  reply_to_id: string;
  ua: string;
  cap_token: string;
  is_admin?: boolean;
  badge_name?: string;
}

export interface RformSubmitResponse {
  ok: true;
  id: string;
}

export interface RformAuthConfig {
  ok: true;
  cap_enabled: boolean;
  sitekey: string;
  cap_endpoint: string;
  cap_configured: boolean;
}

export interface RformAuthTokenResponse {
  ok: true;
  token: string;
  expires_at: string;
  scopes: string[];
  scope_target: {
    type: string;
    id: string;
    slug: string;
  };
  admin: {
    id: string;
    email: string;
    is_admin: boolean;
  };
}

export interface RformAuthStatus {
  ok: true;
  authenticated: boolean;
  is_admin: boolean;
  admin?: {
    id: string;
    email: string;
  };
  scopes?: string[];
  scope_target?: {
    type: string;
    id: string;
    slug: string;
  };
  in_scope?: boolean;
  expires_at?: string;
  code?: string;
}

export interface RformErrorPayload {
  ok?: false;
  code?: string;
  error?: string;
  msg?: string;
  message?: string;
  field?: string;
  need_captcha?: boolean;
  [key: string]: unknown;
}
