/**
 * 举报弹窗的预填写。
 *
 * 从被举报评论生成：
 * - 页面链接（带评论锚点）
 * - 评论定位信息（ID、作者、原文摘要）
 *
 * 同时兼容旧 Artalk 的图片 HTML 和新 rform 的 `:[key]` 表情标记。
 */
export interface ReportPrefillSource {
  id: string | number;
  nickname: string;
  content: string;
  pageUrl: string;
  /** 评论卡片的 DOM id 前缀，默认 atk-comment- */
  anchorPrefix?: string;
}

export interface ReportPrefill {
  targetUrl: string;
  commentRef: string;
}

export function buildReportPrefill(source: ReportPrefillSource): ReportPrefill {
  let text = '';
  try {
    text = new DOMParser().parseFromString(source.content, 'text/html').body.textContent ?? '';
  } catch {
    text = source.content;
  }

  text = text
    .replace(/:\[([^\]\n]+)\]/g, (_, key: string) => `[表情:${key.trim()}]`)
    .replace(/\s+/g, ' ')
    .trim();

  const anchorPrefix = source.anchorPrefix ?? 'atk-comment-';
  const commentRef = (
    '评论 ID：' +
    source.id +
    '\n作者：' +
    source.nickname +
    '\n原文：' +
    text.slice(0, 600)
  ).slice(0, 1000);

  return {
    targetUrl: `${source.pageUrl}#${anchorPrefix}${source.id}`,
    commentRef,
  };
}
