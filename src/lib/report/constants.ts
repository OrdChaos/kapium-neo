/**
 * 评论举报表单常量
 *
 * 仅前端使用；rform 表单 ID 与任何 secret 都不放在前端。
 */
export const REPORT_API_URL = 'https://statistics.ordchaos.com/api/forms/comment-report/submit';

export const CAP_ENDPOINT = 'https://verify.ordchaos.com';
export const CAP_SITE_KEY = '0272a21142';
export const CAP_API_ENDPOINT = `${CAP_ENDPOINT}/${CAP_SITE_KEY}/`;

export const REPORT_TYPES = [
  '违法违规内容',
  '垃圾广告或引流',
  '辱骂或人身攻击',
  '隐私或个人信息泄露',
  '著作权或知识产权侵权',
  '其他',
] as const;

export const REPORTER_ROLES = ['普通用户', '权利人', '权利人授权的代理人'] as const;

export interface ReportFormState {
  report_type: string;
  target_url: string;
  comment_ref: string;
  reporter_role: string;
  description: string;
  evidence_url: string;
  contact_email: string;
}

export const EMPTY_REPORT_FORM: ReportFormState = {
  report_type: '',
  target_url: '',
  comment_ref: '',
  reporter_role: '',
  description: '',
  evidence_url: '',
  contact_email: '',
};

export const REPORT_INPUT_CLASS =
  'border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex w-full rounded-md border px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50';

export type ReportFieldErrors = Partial<Record<keyof ReportFormState, string>>;
