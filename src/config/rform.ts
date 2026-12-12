/**
 * rform 评论后端配置
 *
 * 评论 UI 的纯展示配置不再从后端读取；Cap 的 endpoint 来自表单详情。
 */
export const rformConfig = {
  /** 评论区总开关 */
  enabled: true,
  /** rform 站点根地址（不要带 /api） */
  apiBase: 'https://statistics.ordchaos.com',
  /** 评论表单组 slug */
  groupSlug: 'blog-comments',
  /** 举报表单 slug（同一 rform 站点） */
  reportFormSlug: 'comment-report',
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
  // rform 的 email_encrypted 是邮箱 SHA256；WeAvatar 按哈希长度识别，无需 sha256=1
  gravatar: {
    mirror: 'https://weavatar.com/avatar/',
    params: 'd=mp&s=240',
  },
  pagination: {
    pageSize: rformConfig.pageSize,
    readMore: true,
  },
  noComment: '暂无评论，来抢沙发吧～',
  // 与 Artalk 后台当前配置一致；Artalk 用 <br>，这里转成 textarea 可直接使用的换行
  placeholder:
    '头像可在 weavatar.com 注册并上传，或使用 QQ 邮箱以使用 QQ 头像\n' +
    '评论区支持 Markdown格式文本，可点击“预览”查看评论样式\n' +
    '请确保评论内容的真实、友善\n' +
    '快来发一条评论吧！',
  sendBtn: '发表评论',
  preview: true,
} as const;

export type RformConfig = typeof rformConfig;
