import {
  REPORTER_ROLES,
  REPORT_TYPES,
  type ReportFieldErrors,
  type ReportFormState,
} from './constants';

/** 举报表单前端校验；后端仍会做最终校验 */
export function validateReportForm(form: ReportFormState): ReportFieldErrors {
  const errors: ReportFieldErrors = {};

  if (!(REPORT_TYPES as readonly string[]).includes(form.report_type)) {
    errors.report_type = '请选择举报类型';
  }

  const targetUrl = form.target_url.trim();
  if (!targetUrl) {
    errors.target_url = '请填写评论所在页面的链接';
  } else if (!/^https?:\/\//i.test(targetUrl)) {
    errors.target_url = '链接必须以 http:// 或 https:// 开头';
  } else if (targetUrl.length > 500) {
    errors.target_url = '链接不能超过 500 个字符';
  } else {
    try {
      const parsed = new URL(targetUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.target_url = '仅支持 http/https 链接';
      }
    } catch {
      errors.target_url = '请输入有效的 http/https 链接';
    }
  }

  const commentRef = form.comment_ref.trim();
  if (!commentRef) {
    errors.comment_ref = '请填写评论原文或可定位信息';
  } else if (commentRef.length > 1000) {
    errors.comment_ref = '不能超过 1000 字';
  }

  if (!(REPORTER_ROLES as readonly string[]).includes(form.reporter_role)) {
    errors.reporter_role = '请选择举报人身份';
  }

  const description = form.description.trim();
  if (!description) {
    errors.description = '请填写具体说明';
  } else if (description.length > 1000) {
    errors.description = '不能超过 1000 字';
  }

  if (form.evidence_url.trim().length > 1000) {
    errors.evidence_url = '不能超过 1000 字';
  }

  const email = form.contact_email.trim();
  if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320)) {
    errors.contact_email = '请输入有效的邮箱地址';
  }

  return errors;
}
