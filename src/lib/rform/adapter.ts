/**
 * rform DTO → 评论 UI 模型的适配层。
 *
 * UI 只消费 CommentItem/RformCommentTreeNode；不要在这里依赖表单字段的原始结构。
 */
import { rformConfig } from '@/config/rform';
import type { RformResultFields, RformResultItem } from './types';

export interface RformCommentItem {
  id: string;
  path: string;
  nickname: string;
  website: string | null;
  content: string;
  /** 直接父评论 id；根评论为 null */
  parentId: string | null;
  /** 根评论 id；根评论为 null；用于回复通知/父级校验 */
  rootId: string | null;
  createdAt: string;
  isAdmin: boolean;
  isPinned: boolean;
  status: 'visible' | 'pending' | 'rejected' | 'archived';
  likes: number;
  dislikes: number;
  userVote: 1 | -1 | 0;
  emailHash: string | null;
  ipRegion: string;
  ua: string;
  badgeName: string;
}

export interface RformCommentTreeNode extends RformCommentItem {
  replies: RformCommentTreeNode[];
  /** 直接父评论昵称（回复某条回复时给 UI 显示） */
  replyToNick?: string;
  /** 父评论尚未加载出来时的顶层兜底标记 */
  orphan?: boolean;
}

/**
 * 把文章路径归一化成 rform 的 form_key。
 *
 * 必须与预建脚本完全一致，例如：
 * `/posts/c9c6cb4f/` → `posts:c9c6cb4f`
 */
export function pageKeyToFormKey(pageKey: string): string {
  return pageKey
    .trim()
    .replace(/^\/+|\/+$/g, '')
    .replace(/[^A-Za-z0-9_.:-]+/g, ':')
    .slice(0, 128);
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function asBoolean(value: unknown): boolean {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function mapStatus(status: string): Pick<RformCommentItem, 'status' | 'isPinned'> {
  if (status === 'pinned') return { status: 'visible', isPinned: true };
  if (status === 'new') return { status: 'pending', isPinned: false };
  if (status === 'rejected') return { status: 'rejected', isPinned: false };
  if (status === 'archived') return { status: 'archived', isPinned: false };
  return { status: 'visible', isPinned: false };
}

/** 单条 rform 提交 → UI 评论模型 */
export function adaptResult(item: RformResultItem, pageKey: string): RformCommentItem {
  const fields: RformResultFields = item.fields ?? {};
  const isAdmin = asBoolean(fields.is_admin);
  const status = mapStatus(item.status);
  const parentId = asString(fields.reply_to_id) || null;
  const rootId = asString(fields.root_id) || null;
  const emailHash = asString(fields.email_encrypted);

  return {
    id: item.id,
    path: pageKey,
    nickname: asString(fields.nick),
    website: asString(fields.link) || null,
    content: asString(fields.content),
    parentId,
    rootId,
    createdAt: item.created_at,
    isAdmin,
    isPinned: status.isPinned,
    status: status.status,
    likes: 0,
    dislikes: 0,
    userVote: 0,
    emailHash: /^[a-f0-9]{64}$/i.test(emailHash) ? emailHash.toLowerCase() : null,
    ipRegion: asString(fields.ip_region),
    ua: asString(fields.ua),
    badgeName: asString(fields.badge_name) || (isAdmin ? rformConfig.adminBadgeName : ''),
  };
}

export function adaptResults(items: RformResultItem[], pageKey: string): RformCommentItem[] {
  return items.map((item) => adaptResult(item, pageKey));
}

function timestamp(item: RformCommentItem): number {
  const value = Date.parse(item.createdAt);
  return Number.isFinite(value) ? value : 0;
}

/**
 * 合并置顶、本人提交和公开评论；按 id 去重。
 * 同一 id 在多个列表出现时，先传入的列表优先。
 */
export function mergeCommentItems(...lists: RformCommentItem[][]): RformCommentItem[] {
  const map = new Map<string, RformCommentItem>();
  for (const list of lists) {
    for (const item of list) {
      if (!map.has(item.id)) map.set(item.id, item);
    }
  }

  return [...map.values()].sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return timestamp(b) - timestamp(a);
  });
}

/**
 * 把扁平评论组织成「单层嵌套」：
 *
 * - 根评论保持顶层；
 * - 所有后代回复都挂到所属根评论下，不再继续嵌套；
 * - replyToNick 记录直接父评论昵称，用于「回复 @xxx」；
 * - 父评论未加载：作为顶层卡片并标记 orphan；
 * - 置顶根评论优先，其余根评论按时间倒序；回复按时间正序。
 */
export function buildCommentTree(items: RformCommentItem[]): RformCommentTreeNode[] {
  const map = new Map<string, RformCommentTreeNode>();
  for (const item of items) {
    map.set(item.id, { ...item, replies: [] });
  }

  const roots: RformCommentTreeNode[] = [];
  for (const item of items) {
    const node = map.get(item.id);
    if (!node) continue;

    if (!item.parentId) {
      roots.push(node);
      continue;
    }

    const parent = map.get(item.parentId);
    if (!parent) {
      node.orphan = true;
      roots.push(node);
      continue;
    }

    node.replyToNick = parent.nickname;

    // 沿 parent 链上溯到根；所有层级都只挂到根评论下。
    let root = parent;
    const seen = new Set<string>([node.id]);
    while (root.parentId && !seen.has(root.id)) {
      seen.add(root.id);
      const nextParent = map.get(root.parentId);
      if (!nextParent) break;
      root = nextParent;
    }

    if (root === node) {
      roots.push(node);
    } else {
      root.replies.push(node);
    }
  }

  for (const root of roots) {
    root.replies.sort((a, b) => timestamp(a) - timestamp(b));
  }

  roots.sort((a, b) => {
    if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
    return timestamp(b) - timestamp(a);
  });

  return roots;
}

/**
 * 根据父评论计算提交时需要的 root_id / reply_to_id。
 *
 * - 根评论：两个字段都为空；
 * - 直接回复根评论：root_id = 根 id，reply_to_id = 根 id；
 * - 回复某条回复：root_id = 根 id，reply_to_id = 直接父 id。
 */
export function getReplyRefs(parent: RformCommentItem | null | undefined): {
  rootId: string;
  replyToId: string;
} {
  if (!parent) return { rootId: '', replyToId: '' };
  return {
    rootId: parent.rootId || parent.id,
    replyToId: parent.id,
  };
}
