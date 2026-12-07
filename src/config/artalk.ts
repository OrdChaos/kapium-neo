export const artalkConfig = {
  enabled: false, // 公安备案完成前暂时隐藏评论区，备案后改回 true
  server: 'https://comment.ordchaos.com',
  siteName: '谐元场域',
  adminToken: '',
  /**
   * Cap 验证码（前端自渲染）。
   * 填了 endpoint + keyId 后，评论表单会直接渲染 Cap 组件，
   * 验证成功后把 token 交给 Artalk 的 /captcha/verify，不再使用 Artalk 的 iframe 页。
   */
  capCaptcha: {
    endpoint: '', // 例如 https://cap.ordchaos.com
    keyId: '', // Cap 控制台创建的站点 Key
  },
} as const;

export type ArtalkConfig = typeof artalkConfig;
