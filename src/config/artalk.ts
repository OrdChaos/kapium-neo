export const artalkConfig = {
  enabled: true, // 公安备案完成前暂时隐藏评论区，备案后改回 true
  server: 'https://comment.ordchaos.com',
  siteName: '谐元场域',
  adminToken: '',
  /**
   * Cap 验证码（前端自渲染）。
   * 填了 endpoint + keyId 后，评论表单会直接渲染 Cap 组件，
   * 验证成功后把 token 交给 Artalk 的 /captcha/verify，不再使用 Artalk 的 iframe 页。
   */
  capCaptcha: {
    endpoint: 'https://verify.ordchaos.com',
    keyId: '2159863ccd',
  },
} as const;

export type ArtalkConfig = typeof artalkConfig;
