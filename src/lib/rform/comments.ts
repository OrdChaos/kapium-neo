/**
 * rform 评论读取与提交。
 *
 * 访客视角需要合并：
 *   - pinned（首屏预取）
 *   - approved（分页）
 *   - submissions/mine（本人待审）
 * 管理员视角直接读 /results（带 Bearer），包含全部可读状态。
 */
import { commentUiConfig, rformConfig } from '@/config/rform';
import type { RformClient } from './client';
import {
  adaptResults,
  buildCommentTree,
  getReplyRefs,
  mergeCommentItems,
  type RformCommentItem,
  type RformCommentTreeNode,
} from './adapter';
import { resolveForm, resolveFormMeta } from './forms';
import { getSubmitterToken } from './submitter';
import type {
  RformFormMeta,
  RformFormRef,
  RformMineResponse,
  RformResultItem,
  RformResultsResponse,
  RformSubmitPayload,
  RformSubmitResponse,
} from './types';

export interface FetchResultsOptions {
  status?: string;
  page?: number;
  limit?: number;
  cursor?: string;
}

function clampLimit(limit: number): number {
  return Math.max(1, Math.min(50, Math.floor(limit)));
}

export function fetchResults(
  client: RformClient,
  slug: string,
  options: FetchResultsOptions = {},
): Promise<RformResultsResponse> {
  return client.get<RformResultsResponse>(
    `/api/forms/${encodeURIComponent(slug)}/results`,
    {
      status: options.status,
      page: options.page ?? 1,
      limit: clampLimit(options.limit ?? rformConfig.pageSize),
      cursor: options.cursor,
    },
    'auto',
  );
}

/** 拉取本人提交；没有本地 submitter token 时不发请求 */
export async function fetchMine(
  client: RformClient,
  slug: string,
  options: { page?: number; limit?: number; cursor?: string } = {},
): Promise<RformMineResponse | null> {
  if (!client.hasSubmitterToken) return null;

  return client.get<RformMineResponse>(
    `/api/forms/${encodeURIComponent(slug)}/submissions/mine`,
    {
      page: options.page ?? 1,
      limit: clampLimit(options.limit ?? rformConfig.pinnedPageSize),
      cursor: options.cursor,
    },
    'submitter',
  );
}

export interface SubmitCommentInput {
  pageKey: string;
  nickname: string;
  email: string;
  content: string;
  website?: string;
  /** 被回复的评论；根评论不传 */
  parent?: RformCommentItem | null;
  ua?: string;
  capToken: string;
}

/** 按页面路径提交评论；内部先解析 form */
export async function submitComment(
  client: RformClient,
  input: SubmitCommentInput,
): Promise<RformSubmitResponse> {
  const form = await resolveForm(client, input.pageKey);
  return submitToForm(client, form.slug, input);
}

/** 已知 form slug 时提交，避免重复 lookup */
export async function submitToForm(
  client: RformClient,
  slug: string,
  input: SubmitCommentInput,
): Promise<RformSubmitResponse> {
  // 匿名访客首次提交时生成并绑定 submitter token；管理员态不生成 guest 身份。
  if (!client.hasToken && !client.hasSubmitterToken) {
    const token = getSubmitterToken(client.apiBase, true);
    if (token) client.setSubmitterToken(token);
  }

  const refs = getReplyRefs(input.parent);

  // 不要在这里翻译 :[key] 表情标记；rform 只存标记，渲染阶段再调用
  // renderRformEmoticons()，避免后端净化器剥掉 <img>/atk-emoticon。
  const payload: RformSubmitPayload = {
    nick: input.nickname,
    email: input.email,
    link: input.website ?? '',
    content: input.content,
    root_id: refs.rootId,
    reply_to_id: refs.replyToId,
    ua: input.ua ?? '',
    cap_token: input.capToken,
  };

  if (client.hasToken) {
    payload.is_admin = true;
    payload.badge_name = rformConfig.adminBadgeName;
  }

  return client.post<RformSubmitResponse>(
    `/api/forms/${encodeURIComponent(slug)}/submit`,
    payload,
    'auto',
  );
}

export interface CommentFeedOptions {
  pageSize?: number;
  /** 显式指定管理员视角；默认跟随 client.hasToken */
  admin?: boolean;
}

export interface CommentFeedSnapshot {
  form: RformFormRef;
  meta: RformFormMeta;
  items: RformCommentItem[];
  tree: RformCommentTreeNode[];
  hasMore: boolean;
  page: number;
  total?: number;
}

/**
 * 评论 Feed：负责首屏合并和后续 approved 分页。
 *
 * 用法：
 *   const feed = new RformCommentFeed(client, pageKey);
 *   const first = await feed.init();
 *   const next = await feed.loadMore(); // null 表示没有更多
 */
export class RformCommentFeed {
  private readonly client: RformClient;
  private readonly pageKey: string;
  private readonly limit: number;
  private readonly adminOverride?: boolean;

  private form: RformFormRef | null = null;
  private meta: RformFormMeta | null = null;
  private admin = false;
  private initialized = false;

  private pinned: RformCommentItem[] = [];
  private approved: RformCommentItem[] = [];
  private mine: RformCommentItem[] = [];
  private adminItems: RformCommentItem[] = [];

  private approvedPage = 0;
  private adminPage = 0;
  private hasMore = false;
  private total?: number;

  constructor(client: RformClient, pageKey: string, options: CommentFeedOptions = {}) {
    this.client = client;
    this.pageKey = pageKey;
    this.limit = clampLimit(options.pageSize ?? commentUiConfig.pagination.pageSize);
    this.adminOverride = options.admin;
  }

  async init(): Promise<CommentFeedSnapshot> {
    if (this.initialized) return this.snapshot();

    const { form, meta } = await resolveFormMeta(this.client, this.pageKey);
    this.form = form;
    this.meta = meta;
    this.admin = this.adminOverride ?? this.client.hasToken;

    if (this.admin) {
      const res = await fetchResults(this.client, form.slug, { page: 1, limit: this.limit });
      this.adminItems = adaptResults(res.results, this.pageKey);
      this.adminPage = 1;
      this.hasMore = res.has_more;
      this.total = res.pagination?.total_count;
    } else {
      const hasPinned = meta.statuses.some((status) => status.key === 'pinned');
      const [pinned, approved, mine] = await Promise.all([
        hasPinned
          ? fetchResults(this.client, form.slug, {
              status: 'pinned',
              page: 1,
              limit: rformConfig.pinnedPageSize,
            })
          : null,
        fetchResults(this.client, form.slug, {
          status: 'approved',
          page: 1,
          limit: this.limit,
        }),
        fetchMine(this.client, form.slug, { page: 1, limit: rformConfig.pinnedPageSize }),
      ]);

      this.pinned = pinned ? adaptResults(pinned.results, this.pageKey) : [];
      this.approved = adaptResults(approved.results, this.pageKey);
      this.mine = mine ? adaptResults(mine.submissions, this.pageKey) : [];
      this.approvedPage = 1;
      this.hasMore = approved.has_more;
      this.total = approved.pagination?.total_count;
    }

    this.initialized = true;
    return this.snapshot();
  }

  async loadMore(): Promise<CommentFeedSnapshot | null> {
    if (!this.initialized || !this.hasMore || !this.form) return null;

    if (this.admin) {
      const nextPage = this.adminPage + 1;
      const res = await fetchResults(this.client, this.form.slug, {
        page: nextPage,
        limit: this.limit,
      });
      this.adminItems = mergeCommentItems(this.adminItems, adaptResults(res.results, this.pageKey));
      this.adminPage = nextPage;
      this.hasMore = res.has_more;
      this.total = res.pagination?.total_count;
    } else {
      const nextPage = this.approvedPage + 1;
      const res = await fetchResults(this.client, this.form.slug, {
        status: 'approved',
        page: nextPage,
        limit: this.limit,
      });
      this.approved = mergeCommentItems(this.approved, adaptResults(res.results, this.pageKey));
      this.approvedPage = nextPage;
      this.hasMore = res.has_more;
      this.total = res.pagination?.total_count;
    }

    return this.snapshot();
  }

  snapshot(): CommentFeedSnapshot {
    if (!this.form || !this.meta) {
      throw new Error('RformCommentFeed 尚未初始化');
    }

    const items = this.admin
      ? mergeCommentItems(this.adminItems)
      : mergeCommentItems(this.pinned, this.mine, this.approved);

    return {
      form: this.form,
      meta: this.meta,
      items,
      tree: buildCommentTree(items),
      hasMore: this.hasMore,
      page: this.admin ? this.adminPage : this.approvedPage,
      total: this.total,
    };
  }
}

/** 只做一次首屏读取的便捷函数 */
export async function fetchCommentFeed(
  client: RformClient,
  pageKey: string,
  options: CommentFeedOptions = {},
): Promise<CommentFeedSnapshot> {
  return new RformCommentFeed(client, pageKey, options).init();
}

/** 供 UI 显示“回复某条更早评论”等兜底用 */
export function isUnloadedParent(item: RformCommentItem, loadedIds: Set<string>): boolean {
  return Boolean(item.parentId && !loadedIds.has(item.parentId));
}

export type { RformResultItem };
