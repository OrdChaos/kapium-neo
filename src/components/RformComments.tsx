import { useState, useEffect, useCallback, useMemo, useRef, useId } from 'react';
import { Button } from '@/components/ui/button';
import Modal from '@/components/ui/modal';
import {
  MessageCircle,
  Flag,
  Pin,
  LoaderCircle,
  FaceSlightlySmiling,
  MapPin,
  Globe,
  Monitor,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkBreaks from 'remark-breaks';
import rehypeRaw from 'rehype-raw';
import { showToast } from '@/lib/toast';
import { buildReportPrefill } from '@/lib/report/prefill';
import insane from 'insane';
import { cn } from '@/lib/utils';
import { commentUiConfig, rformConfig } from '@/config/rform';
import {
  RformApiError,
  RformCommentFeed,
  createRformClient,
  ensureSubmitterToken,
  getAuthConfig,
  isRformError,
  loadRformEmoticonGroups,
  loadRformEmoticonMap,
  login as adminLogin,
  renderRformEmoticons,
  restoreAdminSession,
  submitComment,
  type RformAuthConfig,
  type RformChallenge,
  type RformCommentItem,
  type RformCommentTreeNode,
  type RformEmoticonGroup,
  type RformEmoticonMap,
  type RformFormMeta,
} from '@/lib/rform';
import RformCap from '@/components/comment/RformCap';

interface FormData {
  nickname: string;
  email: string;
  website: string;
  content: string;
}

type NestedComment = RformCommentTreeNode;

function formatTime(ts: string): string {
  const diff = Date.now() - new Date(ts).getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  if (seconds < 60) return '刚刚';
  if (minutes < 60) return `${minutes}分钟前`;
  if (hours < 24) return `${hours}小时前`;
  if (days <= 3) return `${days}天前`;
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type UaInfo = { os: string; browser: string };

function parseUa(ua: string): UaInfo {
  const info: UaInfo = { os: '', browser: '' };
  if (!ua) return info;
  if (ua.includes('Windows')) info.os = 'Windows';
  else if (ua.includes('Mac OS') || ua.includes('Macintosh')) info.os = 'macOS';
  else if (ua.includes('Linux') && !ua.includes('Android')) info.os = 'Linux';
  else if (ua.includes('Android')) info.os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) info.os = 'iOS';
  if (ua.includes('Edg/')) info.browser = 'Edge';
  else if (ua.includes('Firefox/')) info.browser = 'Firefox';
  else if (ua.includes('Chrome/')) info.browser = 'Chrome';
  else if (ua.includes('Safari/')) info.browser = 'Safari';
  return info;
}

const OS_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  Windows: Monitor,
  macOS: Monitor,
  Linux: Monitor,
  Android: Monitor,
  iOS: Monitor,
};

interface FrontendConf {
  emoticons?: string;
  gravatar?: { mirror?: string; params?: string };
  pagination?: { pageSize?: number; readMore?: boolean; autoLoad?: boolean };
  noComment?: string;
  placeholder?: string;
  sendBtn?: string;
  preview?: boolean;
}

const DEFAULT_CONF: FrontendConf = {
  emoticons: commentUiConfig.emoticons,
  gravatar: commentUiConfig.gravatar,
  pagination: {
    pageSize: commentUiConfig.pagination.pageSize,
    readMore: commentUiConfig.pagination.readMore,
    autoLoad: false,
  },
  noComment: commentUiConfig.noComment,
  placeholder: commentUiConfig.placeholder,
  sendBtn: commentUiConfig.sendBtn,
  preview: commentUiConfig.preview,
};

function sanitizeCommentHtml(html: string): string {
  try {
    const fn = typeof insane === 'function' ? insane : (insane as any)?.default;
    if (typeof fn !== 'function') return html.replace(/<[^>]*>/g, '');
    return fn(html, {
      allowedSchemes: ['http', 'https', 'mailto'],
      allowedTags: [
        'a',
        'abbr',
        'b',
        'blockquote',
        'br',
        'caption',
        'code',
        'del',
        'details',
        'div',
        'em',
        'h1',
        'h2',
        'h3',
        'h4',
        'h5',
        'h6',
        'hr',
        'i',
        'img',
        'ins',
        'kbd',
        'li',
        'main',
        'mark',
        'ol',
        'p',
        'pre',
        'section',
        'span',
        'strike',
        'strong',
        'sub',
        'summary',
        'sup',
        'table',
        'tbody',
        'td',
        'th',
        'thead',
        'tr',
        'u',
        'ul',
      ],
      allowedAttributes: {
        '*': ['title'],
        a: ['href', 'name', 'target', 'rel'],
        img: ['src', 'alt', 'atk-emoticon', 'loading'],
        code: ['class'],
        span: ['class', 'style'],
      },
    });
  } catch {
    return html.replace(/<[^>]*>/g, '');
  }
}

function safeMarkdownRender(content: string) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, remarkBreaks]}
      rehypePlugins={[rehypeRaw]}
      components={MARKDOWN_COMPONENTS}
    >
      {sanitizeCommentHtml(content)}
    </ReactMarkdown>
  );
}

const ALLOWED_SCHEMES = ['http:', 'https:', 'mailto:'];

type CaptchaState =
  | {
      type: 'image';
      imgData: string;
      target: 'top' | number;
      onVerify: (code: string) => Promise<void>;
      onRefresh: () => Promise<void>;
      onCancel: () => void;
    }
  | {
      type: 'iframe';
      url: string;
      target: 'top' | number;
      onVerified: () => void;
      onCancel: () => void;
    }
  | null;

function safeUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    try {
      parsed = new URL(`https://${url}`);
    } catch {
      return undefined;
    }
  }
  if (!ALLOWED_SCHEMES.includes(parsed.protocol)) return undefined;
  return parsed.href;
}

function sanitizeHtml(html: string): string {
  try {
    const fn = typeof insane === 'function' ? insane : (insane as any)?.default;
    if (typeof fn !== 'function') {
      console.warn(
        '[sanitizeHtml] insane is not callable, type:',
        typeof insane,
        'keys:',
        Object.keys(insane || {}),
      );
      return html.replace(/<[^>]*>/g, '');
    }
    return fn(html, {
      allowedSchemes: ['http', 'https', 'mailto'],
      allowedTags: ['a', 'b', 'br', 'code', 'em', 'i', 'p', 'span', 'strong', 'u'],
      allowedAttributes: {
        a: ['href', 'rel', 'target'],
      },
    });
  } catch (e) {
    console.error('[sanitizeHtml] ERROR:', e);
    return html.replace(/<[^>]*>/g, '');
  }
}

const ALLOWED_IMAGE_HOST = 'www.ordchaos.com';
const REDIRECT_COMMENT = '/redirect-comment/';

const TRUSTED_HOST_SUFFIXES = ['ordchaos.com', 'ordchaos.top'];

function isTrustedHost(hostname: string): boolean {
  return TRUSTED_HOST_SUFFIXES.some(
    (suffix) => hostname === suffix || hostname.endsWith('.' + suffix),
  );
}

const MARKDOWN_COMPONENTS = {
  img: ({ src, alt, class: _, ...rest }: any) => {
    if (src) {
      try {
        const u = new URL(src);
        if (u.hostname === ALLOWED_IMAGE_HOST) {
          return <img src={src} alt={alt} loading="lazy" {...rest} />;
        }
      } catch {}
    }
    return null;
  },
  a: ({ href, children, class: _, ...rest }: any) => {
    if (!href) return <>{children}</>;
    let needsRedirect = false;
    try {
      const parsed = new URL(href);
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const isExternal = !!host && parsed.hostname !== host;
      needsRedirect = isExternal && !isTrustedHost(parsed.hostname);
    } catch {}
    if (needsRedirect) {
      return (
        <a
          href={`${REDIRECT_COMMENT}?url=${encodeURIComponent(href)}`}
          rel="nofollow ugc"
          {...rest}
        >
          {children}
        </a>
      );
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
};

function buildAvatarUrl(hash: string | null, conf: FrontendConf): string | undefined {
  if (!hash) return undefined;
  const g = conf.gravatar ?? {};
  const mirror = g.mirror ?? 'https://www.gravatar.com/avatar/';
  const params = g.params ?? 'd=identicon&s=80';
  return `${mirror.replace(/\/?$/, '/')}${hash}?${params}`;
}

interface EmoticonItem {
  key: string;
  val: string;
}

interface EmoticonGroup {
  name: string;
  type: string;
  items: EmoticonItem[];
}

function parseEmoticonVal(val: string): { text?: string; imgSrc?: string } {
  const imgMatch = val.match(/<img[^>]+src=['"]([^'"]+)['"]/i);
  if (imgMatch) return { imgSrc: imgMatch[1] };
  return { text: val };
}

function AnimatedHint({ text }: { text: string }) {
  const [current, setCurrent] = useState(text);
  const [previous, setPrevious] = useState<string | null>(null);

  useEffect(() => {
    if (text === current) return;
    setPrevious(current);
    setCurrent(text);
  }, [text, current]);

  useEffect(() => {
    if (!previous) return;
    const timer = setTimeout(() => setPrevious(null), 170);
    return () => clearTimeout(timer);
  }, [previous]);

  return (
    <span className="relative block h-4 w-full overflow-hidden text-right text-xs">
      {previous && (
        <span
          key={`hint-out-${previous}`}
          className="text-muted-foreground absolute inset-0 animate-[hint-out_150ms_ease-out_forwards]"
        >
          {previous}
        </span>
      )}
      <span
        key={`hint-in-${current}`}
        className="text-muted-foreground absolute inset-0 animate-[hint-in_150ms_ease-out]"
      >
        {current}
      </span>
    </span>
  );
}

const DEFAULT_CONTENT_MAX_LENGTH = 2000;

interface CommentFormData {
  nickname: string;
  email: string;
  website: string;
  content: string;
}

function RformCommentForm({
  onSubmit,
  onCancel,
  isReply = false,
  replyTo,
  loading = false,
  conf,
  challenge,
  emoticonGroups,
  emoticonMap,
  active = true,
  capReloadKey = 0,
  maxContentLength = DEFAULT_CONTENT_MAX_LENGTH,
}: {
  onSubmit: (data: CommentFormData, capToken: string) => Promise<boolean>;
  onCancel?: () => void;
  isReply?: boolean;
  replyTo?: string;
  loading?: boolean;
  conf: FrontendConf;
  challenge: RformChallenge | null;
  emoticonGroups: RformEmoticonGroup[];
  emoticonMap: RformEmoticonMap;
  /** 折叠中的回复表单不渲染 Cap */
  active?: boolean;
  /** 管理员登录完成后强制重载 Cap */
  capReloadKey?: number;
  /** 评论内容字符上限，来自 rform content 字段 */
  maxContentLength?: number;
}) {
  const [formData, setFormData] = useState<CommentFormData>({
    nickname: '',
    email: '',
    website: '',
    content: '',
  });
  const [showPreview, setShowPreview] = useState(false);
  const [showEmoticons, setShowEmoticons] = useState(false);
  const [activeEmoticonTab, setActiveEmoticonTab] = useState('');
  const [capToken, setCapToken] = useState('');
  const [capResetKey, setCapResetKey] = useState(0);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const emoticonBtnRef = useRef<HTMLButtonElement>(null);
  const emoticonPickerId = useId();

  const locked = loading;
  const capRequired = active && Boolean(challenge);
  const capUnavailable = active && !challenge;
  const contentLength = Array.from(formData.content).length;
  const nearLimit = contentLength >= maxContentLength * 0.9;
  const atLimit = contentLength >= maxContentLength;

  useEffect(() => {
    try {
      const raw = localStorage.getItem('rform-form') ?? localStorage.getItem('artalk-form');
      if (!raw) return;
      const saved = JSON.parse(raw);
      setFormData((prev) => ({
        ...prev,
        nickname: saved.nickname || prev.nickname,
        email: saved.email || prev.email,
        website: saved.website || prev.website,
      }));
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'rform-form',
        JSON.stringify({
          nickname: formData.nickname,
          email: formData.email,
          website: formData.website,
        }),
      );
    } catch {}
  }, [formData.nickname, formData.email, formData.website]);

  useEffect(() => {
    if (!active && capToken) setCapToken('');
  }, [active, capToken]);

  useEffect(() => {
    if (capReloadKey <= 0) return;
    setCapToken('');
    setCapResetKey((key) => key + 1);
  }, [capReloadKey]);

  useEffect(() => {
    if (!showEmoticons) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!pickerRef.current?.contains(target) && !emoticonBtnRef.current?.contains(target)) {
        setShowEmoticons(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setShowEmoticons(false);
        emoticonBtnRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [showEmoticons]);

  useEffect(() => {
    if (emoticonGroups.length === 0) return;
    if (!emoticonGroups.some((group) => group.name === activeEmoticonTab)) {
      setActiveEmoticonTab(emoticonGroups[0].name);
    }
  }, [emoticonGroups, activeEmoticonTab]);

  const activeGroup = emoticonGroups.find((group) => group.name === activeEmoticonTab);

  const insertEmoticon = (key: string) => {
    const el = textareaRef.current;
    if (!el) return;
    const marker = `:[${key}]`;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const before = formData.content.slice(0, start);
    const after = formData.content.slice(end);
    setFormData((prev) => ({ ...prev, content: before + marker + after }));
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + marker.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const resetCap = () => {
    setCapToken('');
    setCapResetKey((key) => key + 1);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (locked) return;
    if (!formData.nickname.trim() || !formData.email.trim() || !formData.content.trim()) {
      showToast('请填写昵称、邮箱和评论内容', 2000, 'error');
      return;
    }
    if (capUnavailable) {
      showToast('人机验证配置尚未加载完成', 2000, 'error');
      return;
    }
    if (capRequired && !capToken) {
      showToast('请先完成人机验证', 2000, 'error');
      return;
    }

    const normalizedWebsite = formData.website.trim()
      ? formData.website.includes('://')
        ? formData.website.trim()
        : `https://${formData.website.trim()}`
      : '';

    try {
      const ok = await onSubmit({ ...formData, website: normalizedWebsite }, capToken);
      if (ok) {
        setFormData((prev) => ({ ...prev, content: '' }));
        setShowPreview(false);
        resetCap();
      }
    } catch (error) {
      // 父层已经处理了错误提示；这里只负责让用户重新验证。
      if (error instanceof RformApiError && error.code === 'captcha_failed') {
        setShowPreview(false);
      }
      resetCap();
    }
  };

  return (
    <div className={isReply ? 'bg-muted/50 mt-4 ml-12 rounded-lg p-4' : ''}>
      {isReply && replyTo && (
        <div className="text-muted-foreground mb-4 text-sm">
          回复 <span className="text-foreground font-medium">{replyTo}</span>
        </div>
      )}
      <form onSubmit={handleSubmit} className="space-y-3">
        <div className="grid gap-4 md:grid-cols-3">
          <input
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            placeholder="昵称 *"
            value={formData.nickname}
            onChange={(e) => setFormData({ ...formData, nickname: e.target.value })}
            disabled={locked}
            required
          />
          <input
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            type="email"
            placeholder="邮箱 *"
            value={formData.email}
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
            disabled={locked}
            required
          />
          <input
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            type="text"
            inputMode="url"
            placeholder="网站（可选）"
            value={formData.website}
            onChange={(e) => setFormData({ ...formData, website: e.target.value })}
            disabled={locked}
          />
        </div>

        <div className="relative">
          <textarea
            ref={textareaRef}
            className="border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex min-h-[80px] w-full resize-none rounded-md border px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50"
            placeholder={conf.placeholder ?? ''}
            value={formData.content}
            onChange={(e) => {
              const chars = Array.from(e.target.value);
              setFormData({
                ...formData,
                content:
                  chars.length > maxContentLength
                    ? chars.slice(0, maxContentLength).join('')
                    : e.target.value,
              });
            }}
            rows={4}
            disabled={locked}
            required
          />
          <div className="mt-2 flex items-center justify-between gap-3">
            <div className="flex items-center">
              <div className="relative">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  ref={emoticonBtnRef}
                  onClick={() => {
                    if (!locked) setShowEmoticons(!showEmoticons);
                  }}
                  disabled={locked}
                  aria-label="插入表情"
                  aria-haspopup="dialog"
                  aria-expanded={showEmoticons}
                  aria-controls={emoticonPickerId}
                  title="表情"
                  className={cn(
                    'text-muted-foreground hover:text-foreground',
                    showEmoticons && 'text-primary',
                  )}
                >
                  <FaceSlightlySmiling className="h-5 w-5" />
                </Button>

                <div
                  ref={pickerRef}
                  id={emoticonPickerId}
                  role="dialog"
                  aria-label="表情选择"
                  className={cn(
                    'bg-popover border-border absolute right-0 bottom-full z-50 mb-2 flex w-80 max-w-[calc(100vw-2rem)] origin-bottom-right flex-col overflow-hidden rounded-xl border text-sm shadow-xl transition-all duration-200 ease-out select-none',
                    showEmoticons && emoticonGroups.length > 0
                      ? 'scale-100 opacity-100'
                      : 'pointer-events-none invisible scale-95 opacity-0',
                  )}
                >
                  <nav className="border-border bg-background flex [scrollbar-width:none] items-center overflow-x-auto border-b px-1 [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden">
                    {emoticonGroups.map((group) => (
                      <button
                        key={group.name}
                        type="button"
                        onClick={() => setActiveEmoticonTab(group.name)}
                        className={cn(
                          'relative flex-shrink-0 px-3 py-2 text-xs font-medium transition-colors',
                          activeEmoticonTab === group.name
                            ? 'text-primary'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {group.name}
                        <span
                          className={cn(
                            'bg-primary absolute right-0 bottom-0 left-0 h-0.5 rounded-full transition-opacity duration-200',
                            activeEmoticonTab === group.name ? 'opacity-100' : 'opacity-0',
                          )}
                        />
                      </button>
                    ))}
                  </nav>
                  <div className="bg-background/50 h-52 [scrollbar-width:thin] [scrollbar-color:var(--border)_transparent] overflow-y-auto p-2">
                    {activeGroup && (
                      <div
                        key={activeGroup.name}
                        className="grid animate-[fade-in_150ms_ease-out] grid-cols-8 gap-1"
                      >
                        {activeGroup.items.map((item) => (
                          <button
                            key={item.key}
                            type="button"
                            onClick={() => {
                              insertEmoticon(item.key);
                              setShowEmoticons(false);
                            }}
                            title={item.key}
                            className="hover:bg-accent flex aspect-square items-center justify-center rounded-md transition-colors active:scale-90"
                          >
                            <img
                              src={item.value}
                              alt={item.key}
                              loading="lazy"
                              className="h-7 w-7 object-contain"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="text-muted-foreground bg-muted/10 border-border/50 flex justify-between border-t px-3 py-1 text-[10px] tracking-tighter uppercase">
                    <span>{activeGroup?.name ?? ''}</span>
                    <span>{activeGroup?.items.length ?? 0}</span>
                  </div>
                </div>
              </div>
            </div>
            <span
              className={cn(
                'text-xs tabular-nums',
                atLimit
                  ? 'text-destructive'
                  : nearLimit
                    ? 'text-yellow-600 dark:text-yellow-500'
                    : 'text-muted-foreground',
              )}
              aria-live="polite"
            >
              {contentLength} / {maxContentLength}
            </span>
          </div>
        </div>

        <div
          className={cn(
            'grid transition-all duration-300 ease-out',
            showPreview ? 'grid-rows-[1fr] opacity-100' : '!mt-0 grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="overflow-hidden">
            <div className="border-border bg-muted/30 mt-4 rounded-lg border p-4">
              <div className="text-muted-foreground mb-2 text-sm font-medium">预览</div>
              <div className="prose prose-sm dark:prose-invert max-w-none">
                {formData.content ? (
                  safeMarkdownRender(renderRformEmoticons(formData.content, emoticonMap))
                ) : (
                  <p className="text-muted-foreground">暂无内容</p>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-0 flex flex-col items-end gap-2">
          {active && (
            <RformCap
              challenge={challenge}
              resetKey={capResetKey}
              onToken={(token) => setCapToken(token)}
            />
          )}
          <p className="text-muted-foreground text-right text-xs">
            {capUnavailable
              ? '人机验证配置加载中…'
              : capRequired
                ? capToken
                  ? '已完成验证，可以发表评论'
                  : '请先完成人机验证'
                : '可直接发表评论'}
          </p>
          <div className="flex gap-2">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
                取消
              </Button>
            )}
            {conf.preview !== false && (
              <Button
                type="button"
                variant="outline"
                onClick={() => setShowPreview(!showPreview)}
                disabled={locked}
              >
                {showPreview ? '编辑' : '预览'}
              </Button>
            )}
            <Button
              type="submit"
              disabled={locked || capUnavailable || (capRequired && !capToken)}
              title={capRequired && !capToken ? '请先完成验证' : undefined}
            >
              {loading && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              {conf.sendBtn || '发表评论'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
}
function CommentItemComponent({
  comment,
  depth = 0,
  onReply,
  replyingTo,
  onSubmitReply,
  onCancelReply,
  loading,
  conf,
  challenge,
  emoticonGroups,
  emoticonMap,
  capReloadKey = 0,
  maxContentLength = DEFAULT_CONTENT_MAX_LENGTH,
}: {
  comment: NestedComment;
  depth?: number;
  onReply: (id: string | null) => void;
  replyingTo: string | null;
  onSubmitReply: (
    parent: RformCommentItem,
    data: CommentFormData,
    capToken: string,
  ) => Promise<boolean>;
  onCancelReply: () => void;
  loading: boolean;
  conf: FrontendConf;
  challenge: RformChallenge | null;
  emoticonGroups: RformEmoticonGroup[];
  emoticonMap: RformEmoticonMap;
  capReloadKey?: number;
  maxContentLength?: number;
}) {
  const ua = parseUa(comment.ua);
  const OSIcon = ua.os ? OS_ICONS[ua.os] : null;

  const openReport = () => {
    const detail = buildReportPrefill({
      id: comment.id,
      nickname: comment.nickname,
      content: comment.content,
      pageUrl: location.origin + location.pathname,
      anchorPrefix: 'comment-',
    });
    window.dispatchEvent(new CustomEvent('open-comment-report', { detail }));
  };

  const website = safeUrl(comment.website);
  const websiteHref = (() => {
    if (!website) return undefined;
    try {
      const parsed = new URL(website);
      const host = typeof window !== 'undefined' ? window.location.hostname : '';
      const isExternal = !!host && parsed.hostname !== host;
      return isExternal && !isTrustedHost(parsed.hostname)
        ? `${REDIRECT_COMMENT}?url=${encodeURIComponent(website)}`
        : website;
    } catch {
      return undefined;
    }
  })();

  return (
    <div
      id={`comment-${comment.id}`}
      className={cn(depth > 0 && 'border-border/60 ml-4 border-l pl-4 sm:ml-6 sm:pl-5')}
    >
      <div className={cn('flex gap-3', depth === 0 ? 'py-4' : 'py-3')}>
        <div
          className={cn(
            'relative flex shrink-0 overflow-hidden rounded-full',
            depth === 0 ? 'size-10' : 'size-8',
          )}
        >
          {comment.emailHash ? (
            <img
              className="aspect-square size-full"
              src={buildAvatarUrl(comment.emailHash, conf)}
              alt={comment.nickname}
            />
          ) : (
            <span className="bg-primary/10 text-primary flex size-full items-center justify-center rounded-full text-xs font-medium">
              {comment.nickname.slice(0, 2).toUpperCase()}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            {websiteHref ? (
              <a
                href={websiteHref}
                target="_blank"
                rel="noopener noreferrer nofollow ugc"
                className={cn(
                  'hover:text-primary font-semibold transition-colors',
                  depth > 0 && 'text-sm',
                )}
              >
                {comment.nickname}
              </a>
            ) : (
              <span className={cn('font-semibold', depth > 0 && 'text-sm')}>
                {comment.nickname}
              </span>
            )}
            {comment.isPinned ? (
              <span className="bg-primary/10 text-primary inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs">
                <Pin className="h-3 w-3" aria-hidden="true" />
                置顶
              </span>
            ) : comment.status === 'pending' ? (
              <span className="rounded bg-yellow-500/10 px-2 py-0.5 text-xs text-yellow-600 dark:text-yellow-500">
                审核中
              </span>
            ) : comment.status === 'rejected' ? (
              <span className="bg-destructive/10 text-destructive rounded px-2 py-0.5 text-xs">
                已拒绝
              </span>
            ) : comment.status === 'archived' ? (
              <span className="rounded bg-zinc-500/10 px-2 py-0.5 text-xs text-zinc-600 dark:text-zinc-400">
                已归档
              </span>
            ) : null}
            {comment.isAdmin && (
              <span className="bg-primary/10 text-primary rounded px-2 py-0.5 text-xs">博主</span>
            )}
            <span className="text-muted-foreground relative top-[1px] text-xs">
              {formatTime(comment.createdAt)}
            </span>
          </div>

          <div
            className={cn(
              'text-foreground prose prose-sm dark:prose-invert mt-1 max-w-none',
              '[&>p]:my-0.5 [&>p:first-child]:mt-0 [&>p:last-child]:mb-0',
              depth > 0 && 'text-sm',
            )}
          >
            {comment.replyToNick && (
              <span className="text-muted-foreground">回复 @{comment.replyToNick}：</span>
            )}
            {safeMarkdownRender(renderRformEmoticons(comment.content, emoticonMap))}
          </div>

          <div className="mt-1 flex items-center justify-between">
            <div className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
              {comment.ipRegion && (
                <span className="inline-flex items-center gap-0.5">
                  <MapPin className="h-3 w-3" />
                  {comment.ipRegion}
                </span>
              )}
              {ua.os && OSIcon && (
                <span className="inline-flex items-center gap-0.5">
                  <OSIcon className="h-3 w-3" />
                  {ua.os}
                </span>
              )}
              {ua.browser && (
                <span className="inline-flex items-center gap-0.5">
                  <Globe className="h-3 w-3" />
                  {ua.browser}
                </span>
              )}
            </div>
            <div className="flex shrink-0 items-center gap-3">
              <button
                type="button"
                onClick={openReport}
                className="text-muted-foreground hover:text-primary flex items-center gap-1 text-sm transition-colors"
                aria-label="举报该评论"
              >
                <Flag className="h-4 w-4" />
                <span>举报</span>
              </button>
              <button
                type="button"
                onClick={() => onReply(comment.id === replyingTo ? null : comment.id)}
                className="text-muted-foreground hover:text-primary flex items-center gap-1 text-sm transition-colors"
              >
                <MessageCircle className="h-4 w-4" />
                <span>回复</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div
        className={cn(
          'grid transition-all duration-300 ease-out',
          replyingTo === comment.id
            ? 'grid-rows-[1fr] opacity-100'
            : 'pointer-events-none grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <RformCommentForm
            key={`reply-${comment.id}-${replyingTo === comment.id}`}
            onSubmit={(data, capToken) => onSubmitReply(comment, data, capToken)}
            onCancel={onCancelReply}
            isReply
            replyTo={comment.nickname}
            loading={loading}
            conf={conf}
            challenge={challenge}
            emoticonGroups={emoticonGroups}
            emoticonMap={emoticonMap}
            active={replyingTo === comment.id}
            capReloadKey={capReloadKey}
            maxContentLength={maxContentLength}
          />
        </div>
      </div>

      {comment.replies.map((reply) => (
        <CommentItemComponent
          key={reply.id}
          comment={reply}
          depth={depth + 1}
          onReply={onReply}
          replyingTo={replyingTo}
          onSubmitReply={onSubmitReply}
          onCancelReply={onCancelReply}
          loading={loading}
          conf={conf}
          challenge={challenge}
          emoticonGroups={emoticonGroups}
          emoticonMap={emoticonMap}
          capReloadKey={capReloadKey}
          maxContentLength={maxContentLength}
        />
      ))}
    </div>
  );
}

function countComments(nodes: RformCommentTreeNode[]): number {
  return nodes.reduce((total, node) => total + 1 + countComments(node.replies), 0);
}

export default function RformComments({ path }: { path: string }) {
  const [client] = useState(() => createRformClient());
  const [conf] = useState<FrontendConf>(DEFAULT_CONF);
  const [comments, setComments] = useState<NestedComment[]>([]);
  const [meta, setMeta] = useState<RformFormMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [topFormKey, setTopFormKey] = useState(0);
  const [authRevision, setAuthRevision] = useState(0);
  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [adminLoginErr, setAdminLoginErr] = useState('');
  const [authConfig, setAuthConfig] = useState<RformAuthConfig | null>(null);
  const [adminCapToken, setAdminCapToken] = useState('');
  const [adminCapResetKey, setAdminCapResetKey] = useState(0);
  const [capReloadKey, setCapReloadKey] = useState(0);
  const [emoticonGroups, setEmoticonGroups] = useState<RformEmoticonGroup[]>([]);
  const [emoticonMap, setEmoticonMap] = useState<RformEmoticonMap>(new Map());
  const feedRef = useRef<RformCommentFeed | null>(null);
  const loaderRef = useRef<HTMLDivElement>(null);
  const adminEmailRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    loadRformEmoticonGroups(commentUiConfig.emoticons)
      .then(setEmoticonGroups)
      .catch(() => {});
    loadRformEmoticonMap(commentUiConfig.emoticons)
      .then(setEmoticonMap)
      .catch(() => {});
  }, []);

  useEffect(() => {
    let cancelled = false;
    restoreAdminSession(client)
      .then((status) => {
        if (cancelled || !status) return;
        setAuthRevision((value) => value + 1);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [client]);

  const load = useCallback(
    async (more = false) => {
      setLoading(true);
      try {
        if (more) {
          const feed = feedRef.current;
          if (!feed) return;
          const snapshot = await feed.loadMore();
          if (snapshot) {
            setComments(snapshot.tree);
            setHasMore(snapshot.hasMore);
          }
          return;
        }

        const feed = new RformCommentFeed(client, path, {
          pageSize: commentUiConfig.pagination.pageSize,
        });
        const snapshot = await feed.init();
        feedRef.current = feed;
        setMeta(snapshot.meta);
        setComments(snapshot.tree);
        setHasMore(snapshot.hasMore);
        setError(null);
      } catch (err) {
        console.error('[RformComments] load failed', err);
        setError(
          err instanceof Error
            ? err.name === 'RformFormNotFoundError'
              ? '该页面还没有创建评论表单'
              : err.message
            : '加载评论失败',
        );
      } finally {
        setLoading(false);
      }
    },
    [client, path],
  );

  useEffect(() => {
    void load();
  }, [load, authRevision]);

  useEffect(() => {
    if (!hasMore) return;
    const el = loaderRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !loading) void load(true);
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, load]);

  useEffect(() => {
    if (!showAdminLogin) return;
    let cancelled = false;
    setAuthConfig(null);
    setAdminLoginErr('');
    getAuthConfig(client)
      .then((config) => {
        if (!cancelled) setAuthConfig(config);
      })
      .catch(() => {
        if (!cancelled) setAdminLoginErr('无法读取管理员登录配置');
      });
    return () => {
      cancelled = true;
    };
  }, [showAdminLogin, client]);

  const adminChallenge = useMemo<RformChallenge | null>(
    () =>
      authConfig?.cap_enabled && authConfig.cap_configured
        ? {
            provider: 'cap',
            available: true,
            sitekey: authConfig.sitekey,
            endpoint: authConfig.cap_endpoint,
          }
        : null,
    [authConfig],
  );

  const submit = async (
    data: CommentFormData,
    parent: RformCommentItem | null,
    capToken: string,
  ): Promise<boolean> => {
    setSubmitting(true);
    try {
      if (!client.hasToken) ensureSubmitterToken(client);
      await submitComment(client, {
        pageKey: path,
        nickname: data.nickname,
        email: data.email,
        website: data.website || undefined,
        content: data.content,
        parent,
        ua: navigator.userAgent,
        capToken,
      });
      showToast(parent ? '回复发表成功！' : '评论发表成功！', 2000, 'success');
      setReplyingTo(null);
      if (!parent) setTopFormKey((key) => key + 1);
      await load();
      return true;
    } catch (err) {
      const code = err instanceof RformApiError ? err.code : '';
      if (code === 'captcha_failed') {
        showToast('人机验证失败，请重新验证后提交', 2500, 'error');
        throw err;
      }
      if (
        code === 'admin_login_required' ||
        code === 'admin_token_expired' ||
        code === 'invalid_admin_token' ||
        code === 'admin_token_scope_mismatch'
      ) {
        setAdminLoginErr('');
        setShowAdminLogin(true);
        return false;
      }
      if (code === 'rate_limited') {
        showToast('提交过于频繁，请稍后再试', 2500, 'error');
      } else if (code === 'captcha_unavailable') {
        showToast('人机验证服务暂不可用，请稍后再试', 2500, 'error');
      } else {
        showToast(err instanceof Error ? err.message : '提交失败，请稍后重试', 3000, 'error');
      }
      return false;
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminLogin = async () => {
    if (!adminEmail.trim() || !adminPassword) {
      setAdminLoginErr('请填写邮箱和密码');
      return;
    }
    if (authConfig?.cap_enabled && authConfig.cap_configured && !adminCapToken) {
      setAdminLoginErr('请先完成人机验证');
      return;
    }

    setSubmitting(true);
    setAdminLoginErr('');
    try {
      await adminLogin(client, {
        email: adminEmail.trim(),
        password: adminPassword,
        capToken: adminCapToken || undefined,
      });
      setShowAdminLogin(false);
      setAdminEmail('');
      setAdminPassword('');
      setAdminCapToken('');
      setAuthRevision((value) => value + 1);
      setCapReloadKey((value) => value + 1);
      showToast('登录成功，请重新完成验证后提交', 3000, 'success');
    } catch (err) {
      const code = err instanceof RformApiError ? err.code : '';
      if (code === 'captcha_failed' || code === 'captcha_unavailable') {
        setAdminLoginErr('人机验证失败，请重新验证');
        setAdminCapToken('');
        setAdminCapResetKey((key) => key + 1);
      } else {
        setAdminLoginErr(err instanceof Error ? err.message : '登录失败');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const closeAdminLogin = () => {
    setShowAdminLogin(false);
    setAdminCapToken('');
    setAdminLoginErr('');
    setAdminPassword('');
  };

  const handleSubmitReply = (parent: RformCommentItem, data: CommentFormData, capToken: string) =>
    submit(data, parent, capToken);

  const maxContentLength = useMemo(
    () =>
      meta?.schema.fields.find((field) => field.name === 'content')?.max_length ??
      DEFAULT_CONTENT_MAX_LENGTH,
    [meta],
  );

  const totalComments = countComments(comments);

  return (
    <div className="w-full" suppressHydrationWarning>
      <RformCommentForm
        key={topFormKey}
        onSubmit={(data, capToken) => submit(data, null, capToken)}
        loading={submitting}
        conf={conf}
        challenge={meta?.challenge ?? null}
        emoticonGroups={emoticonGroups}
        emoticonMap={emoticonMap}
        capReloadKey={capReloadKey}
        maxContentLength={maxContentLength}
      />

      <div className="mt-6" />

      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-lg font-semibold">
          评论 <span className="text-muted-foreground">({totalComments})</span>
        </h3>
      </div>

      {error && <div className="text-destructive py-8 text-center">{error}</div>}

      {loading && comments.length === 0 && (
        <div className="flex justify-center py-12">
          <LoaderCircle className="text-primary h-8 w-8 animate-spin" />
        </div>
      )}

      {!loading && comments.length > 0 && (
        <div className="space-y-2">
          {comments.map((comment) => (
            <CommentItemComponent
              key={comment.id}
              comment={comment}
              onReply={setReplyingTo}
              replyingTo={replyingTo}
              onSubmitReply={handleSubmitReply}
              onCancelReply={() => setReplyingTo(null)}
              loading={submitting}
              conf={conf}
              challenge={meta?.challenge ?? null}
              emoticonGroups={emoticonGroups}
              emoticonMap={emoticonMap}
              capReloadKey={capReloadKey}
              maxContentLength={maxContentLength}
            />
          ))}
        </div>
      )}

      {hasMore && (
        <div ref={loaderRef} className="flex justify-center py-8">
          <LoaderCircle className="text-primary h-6 w-6 animate-spin" />
        </div>
      )}

      {!loading && comments.length === 0 && !error && (
        <div className="text-muted-foreground py-12 text-center">
          {conf.noComment || '暂无评论，来抢沙发吧～'}
        </div>
      )}

      <Modal
        open={showAdminLogin}
        onClose={closeAdminLogin}
        title="管理员登录"
        size="sm"
        className="max-w-[380px]"
        initialFocusRef={adminEmailRef}
        bodyClassName="gap-3"
      >
        <div className="space-y-3">
          <input
            ref={adminEmailRef}
            className="border-input bg-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
            type="email"
            placeholder="邮箱"
            value={adminEmail}
            onChange={(e) => setAdminEmail(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleAdminLogin()}
          />
          <input
            className="border-input bg-background focus-visible:ring-ring flex h-9 w-full rounded-md border px-3 py-1 text-sm focus-visible:ring-2 focus-visible:outline-none"
            type="password"
            placeholder="密码"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void handleAdminLogin()}
          />
          {authConfig?.cap_enabled && authConfig.cap_configured && (
            <RformCap
              challenge={adminChallenge}
              resetKey={adminCapResetKey}
              onToken={(token) => {
                setAdminCapToken(token);
                setAdminLoginErr('');
              }}
            />
          )}
          {adminLoginErr && <p className="text-destructive text-sm">{adminLoginErr}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={closeAdminLogin}>
              取消
            </Button>
            <Button
              onClick={() => void handleAdminLogin()}
              disabled={
                submitting ||
                (Boolean(authConfig?.cap_enabled && authConfig.cap_configured) && !adminCapToken)
              }
            >
              {submitting && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
              登录
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
