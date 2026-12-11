/**
 * rform 评论后端配置
 *
 * 评论 UI 的纯展示配置不再从后端读取；Cap 的 endpoint 来自表单详情。
 */
export const rformConfig = {
  /** rform 站点根地址（不要带 /api） */
  apiBase: 'https://statistics.ordchaos.com',
  /** 评论表单组 slug */
  groupSlug: 'blog-comments',
  /** 单页评论数，rform 上限 50 */
  pageSize: 20,
  /** 置顶评论单独预取时的上限 */
  pinnedPageSize: 50,
  /** 管理员 Bearer Token 的 localStorage key */
  adminTokenStorageKey: 'rform_comment_admin_token',
  /** 匿名访客凭证的 localStorage key 前缀（实际按 apiBase origin 分域） */
  submitterStoragePrefix: 'rform_comment_submitter_token',
  /** 管理员评论的徽章名 */
  adminBadgeName: '博主',
} as const;

/** 纯前端展示配置，替代原 Artalk 的 GET /conf */
export const commentUiConfig = {
  emoticons: '/owo.json',
  gravatar: {
    mirror: 'https://www.gravatar.com/avatar/',
    params: 'd=identicon&s=80',
  },
  pagination: {
    pageSize: rformConfig.pageSize,
    readMore: true,
  },
  noComment: '暂无评论，来抢沙发吧～',
  placeholder: '写下你的评论... 支持 Markdown 语法 *',
  sendBtn: '发表评论',
  preview: true,
} as const;

export type RformConfig = typeof rformConfig;
