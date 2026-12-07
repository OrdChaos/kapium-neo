import { useEffect, useRef, useState } from 'react';
import { ChevronDown, LoaderCircle } from 'lucide-react';
import Modal from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { loadCapWidget } from '@/lib/artalk/cap';

const API_URL = 'https://statistics.ordchaos.com/api/forms/comment-report/submit';
const CAP_ENDPOINT = 'https://verify.ordchaos.com';
const CAP_SITE_KEY = '0272a21142';
const CAP_API_ENDPOINT = `${CAP_ENDPOINT}/${CAP_SITE_KEY}/`;

const REPORT_TYPES = [
  '违法违规内容',
  '垃圾广告或引流',
  '辱骂或人身攻击',
  '隐私或个人信息泄露',
  '著作权或知识产权侵权',
  '其他',
] as const;

const REPORTER_ROLES = ['普通用户', '权利人', '权利人授权的代理人'] as const;

type FormState = {
  report_type: string;
  target_url: string;
  comment_ref: string;
  reporter_role: string;
  description: string;
  evidence_url: string;
  contact_email: string;
};

const EMPTY_FORM: FormState = {
  report_type: '',
  target_url: '',
  comment_ref: '',
  reporter_role: '',
  description: '',
  evidence_url: '',
  contact_email: '',
};

const INPUT_CLASS =
  'border-input bg-background placeholder:text-muted-foreground focus-visible:ring-ring flex w-full rounded-md border px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50';

type FieldErrors = Partial<Record<keyof FormState, string>>;

function ReportCap({ resetKey, onToken }: { resetKey: number; onToken: (token: string) => void }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLElement | null>(null);
  const onTokenRef = useRef(onToken);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    let cancelled = false;
    setError('');
    setReady(false);

    loadCapWidget(CAP_ENDPOINT)
      .then(() => {
        if (cancelled || !containerRef.current) return;

        const widget = document.createElement('cap-widget');
        widget.setAttribute('data-cap-api-endpoint', CAP_API_ENDPOINT);
        widget.setAttribute('data-cap-lang', 'zh-cn');

        const handleSolve = (event: Event) => {
          const token = (event as CustomEvent<{ token?: string }>).detail?.token;
          if (token) onTokenRef.current(token);
        };
        const handleError = () => setError('人机验证加载失败，请重试');

        widget.addEventListener('solve', handleSolve);
        widget.addEventListener('error', handleError);
        widgetRef.current = widget;
        containerRef.current.replaceChildren(widget);
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setError('人机验证加载失败，请检查网络后重试');
      });

    return () => {
      cancelled = true;
      widgetRef.current?.remove();
      widgetRef.current = null;
    };
  }, [resetKey]);

  return (
    <div className="space-y-1.5">
      <div ref={containerRef} className="min-h-[58px] w-full max-w-[260px]" />
      {!ready && !error && <p className="text-muted-foreground text-xs">验证码加载中…</p>}
      {error && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function Field({
  id,
  label,
  required,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
        {required && (
          <span className="text-destructive" aria-hidden="true">
            {' '}
            *
          </span>
        )}
      </label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-muted-foreground text-xs leading-5">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function CommentReportDialog() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [consent, setConsent] = useState(false);
  const [capToken, setCapToken] = useState('');
  const [capSolved, setCapSolved] = useState(false);
  const [capResetKey, setCapResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successId, setSuccessId] = useState<string | null>(null);
  const firstFieldRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleOpen = (event: Event) => {
      const detail =
        (event as CustomEvent<{ targetUrl?: string; commentRef?: string }>).detail ?? {};

      setOpen(true);
      setSuccessId(null);
      setError('');
      setErrors({});
      setSubmitting(false);
      setConsent(false);
      setCapToken('');
      setCapSolved(false);
      setCapResetKey((key) => key + 1);
      setForm({
        ...EMPTY_FORM,
        target_url: detail.targetUrl || `${window.location.origin}${window.location.pathname}`,
        comment_ref: (detail.commentRef ?? '').slice(0, 1000),
      });
    };

    window.addEventListener('open-comment-report', handleOpen);
    return () => window.removeEventListener('open-comment-report', handleOpen);
  }, []);

  const update = (key: keyof FormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const reveal = (id: string) => {
    const el = document.getElementById(id) as HTMLDetailsElement | null;
    if (!el) return;
    el.open = true;

    // 只滚动弹窗内容区，避免整页/卡片被 scrollIntoView 带偏
    requestAnimationFrame(() => {
      const body = el.closest<HTMLElement>('[data-modal-body]');
      if (!body) return;
      const top =
        el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
      body.scrollTo({ top, behavior: 'smooth' });
    });
  };

  const resetCap = () => {
    setCapToken('');
    setCapSolved(false);
    setCapResetKey((key) => key + 1);
  };

  const validate = (): FieldErrors => {
    const next: FieldErrors = {};

    if (!(REPORT_TYPES as readonly string[]).includes(form.report_type)) {
      next.report_type = '请选择举报类型';
    }

    const targetUrl = form.target_url.trim();
    if (!targetUrl) {
      next.target_url = '请填写评论所在页面的链接';
    } else if (!/^https?:\/\//i.test(targetUrl)) {
      next.target_url = '链接必须以 http:// 或 https:// 开头';
    } else if (targetUrl.length > 500) {
      next.target_url = '链接不能超过 500 个字符';
    } else {
      try {
        const parsed = new URL(targetUrl);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          next.target_url = '仅支持 http/https 链接';
        }
      } catch {
        next.target_url = '请输入有效的 http/https 链接';
      }
    }

    const commentRef = form.comment_ref.trim();
    if (!commentRef) {
      next.comment_ref = '请填写评论原文或可定位信息';
    } else if (commentRef.length > 1000) {
      next.comment_ref = '不能超过 1000 字';
    }

    if (!(REPORTER_ROLES as readonly string[]).includes(form.reporter_role)) {
      next.reporter_role = '请选择举报人身份';
    }

    const description = form.description.trim();
    if (!description) {
      next.description = '请填写具体说明';
    } else if (description.length > 1000) {
      next.description = '不能超过 1000 字';
    }

    if (form.evidence_url.trim().length > 1000) {
      next.evidence_url = '不能超过 1000 字';
    }

    const email = form.contact_email.trim();
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320)) {
      next.contact_email = '请输入有效的邮箱地址';
    }

    return next;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (!consent) {
      setError('请先阅读并勾选同意声明');
      return;
    }

    const nextErrors = validate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      setError('请检查标红的字段');
      const first = Object.keys(nextErrors)[0];
      document.getElementById(`report-${first}`)?.focus();
      return;
    }

    if (!capToken) {
      setError('请先完成人机验证');
      return;
    }

    setSubmitting(true);
    setError('');

    const payload: Record<string, string> = {
      report_type: form.report_type,
      target_url: form.target_url.trim(),
      comment_ref: form.comment_ref.trim(),
      reporter_role: form.reporter_role,
      description: form.description.trim(),
      cap_token: capToken,
    };
    if (form.evidence_url.trim()) payload.evidence_url = form.evidence_url.trim();
    if (form.contact_email.trim()) payload.contact_email = form.contact_email.trim();

    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        error?: string;
      };

      if (res.ok && data.ok) {
        setSuccessId(String(data.id ?? ''));
        return;
      }

      const apiError = typeof data.error === 'string' ? data.error : '';
      if (apiError === 'captcha_failed') {
        setError('人机验证失败，请重新完成验证后提交');
      } else if (res.status === 429 || /too many requests/i.test(apiError)) {
        setError('提交过于频繁，请稍后再试');
      } else if (apiError) {
        setError(apiError);
      } else {
        setError('提交失败，请稍后重试');
      }
      resetCap();
    } catch {
      setError('网络错误，请稍后重试');
      resetCap();
    } finally {
      setSubmitting(false);
    }
  };

  const close = () => {
    setOpen(false);
    setCapToken('');
    setCapSolved(false);
    setCapResetKey((key) => key + 1);
  };

  const footer = successId ? (
    <Button onClick={close}>关闭</Button>
  ) : (
    <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-muted-foreground text-xs">请勾选同意声明并完成人机验证后提交。</p>
      <Button
        type="submit"
        form="comment-report-form"
        disabled={submitting || !consent || !capToken}
      >
        {submitting && <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />}
        {submitting ? '提交中…' : '提交举报'}
      </Button>
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={close}
      title="评论举报"
      size="lg"
      placement="top"
      initialFocusRef={firstFieldRef}
      footer={footer}
    >
      {successId ? (
        <div className="space-y-4" role="status">
          <h3 className="text-base font-semibold">举报已提交，编号：{successId}</h3>
          <p className="text-muted-foreground text-sm leading-6">
            我们通常会在 3 个工作日内查看，并在 7
            个工作日内给出初步处理结果。如需补充材料，会通过你填写的邮箱联系。
          </p>
          <p className="text-muted-foreground text-xs leading-5">
            请保留此编号，便于后续查询或补充材料。
          </p>
        </div>
      ) : (
        <form id="comment-report-form" className="space-y-5" onSubmit={handleSubmit} noValidate>
          <p className="text-muted-foreground text-sm leading-6">
            本表单仅受理本站评论区中的违法违规、垃圾广告、人身攻击、隐私泄露及侵权内容。
          </p>
          <p className="text-muted-foreground text-sm leading-6">
            举报前请先阅读《评论举报规则》。请提供能够准确定位评论的页面链接和必要说明。恶意举报、重复举报和明显缺乏依据的举报可能被拒绝，并限制后续提交。
          </p>
          <p className="text-muted-foreground text-sm leading-6">
            提交成功后会生成举报编号，请留存以便后续查询或补充材料。
          </p>

          {error && (
            <div
              className="border-destructive/40 bg-destructive/5 text-destructive rounded-md border p-3 text-sm"
              role="alert"
            >
              {error}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field id="report-report_type" label="举报类型" required error={errors.report_type}>
              <Select
                value={form.report_type}
                onValueChange={(value) => update('report_type', value)}
              >
                <SelectTrigger
                  id="report-report_type"
                  ref={firstFieldRef}
                  className="w-full"
                  aria-invalid={!!errors.report_type}
                  aria-describedby={errors.report_type ? 'report-report_type-error' : undefined}
                >
                  <SelectValue placeholder="请选择" />
                </SelectTrigger>
                <SelectContent className="z-[90]">
                  {REPORT_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field
              id="report-reporter_role"
              label="举报人身份"
              required
              error={errors.reporter_role}
            >
              <Select
                value={form.reporter_role}
                onValueChange={(value) => update('reporter_role', value)}
              >
                <SelectTrigger
                  id="report-reporter_role"
                  className="w-full"
                  aria-invalid={!!errors.reporter_role}
                  aria-describedby={errors.reporter_role ? 'report-reporter_role-error' : undefined}
                >
                  <SelectValue placeholder="请选择" />
                </SelectTrigger>
                <SelectContent className="z-[90]">
                  {REPORTER_ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {role}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          </div>

          <Field
            id="report-target_url"
            label="评论所在页面链接"
            required
            error={errors.target_url}
            hint="请粘贴包含该评论的页面地址，并尽量保留锚点或评论定位参数。"
          >
            <input
              id="report-target_url"
              type="url"
              inputMode="url"
              autoComplete="url"
              className={INPUT_CLASS}
              value={form.target_url}
              onChange={(e) => update('target_url', e.target.value)}
              aria-invalid={!!errors.target_url}
              aria-describedby={
                errors.target_url
                  ? 'report-target_url-error report-target_url-hint'
                  : 'report-target_url-hint'
              }
              maxLength={500}
              required
            />
          </Field>

          <Field
            id="report-comment_ref"
            label="评论定位信息"
            required
            error={errors.comment_ref}
            hint="请粘贴评论原文，或提供评论 ID、楼层、作者昵称等可定位信息。"
          >
            <textarea
              id="report-comment_ref"
              className={`${INPUT_CLASS} min-h-[88px] resize-y`}
              value={form.comment_ref}
              onChange={(e) => update('comment_ref', e.target.value)}
              aria-invalid={!!errors.comment_ref}
              aria-describedby={
                errors.comment_ref
                  ? 'report-comment_ref-error report-comment_ref-hint'
                  : 'report-comment_ref-hint'
              }
              maxLength={1000}
              rows={3}
              required
            />
            <p className="text-muted-foreground text-right text-xs" aria-hidden="true">
              {form.comment_ref.length}/1000
            </p>
          </Field>

          <Field
            id="report-description"
            label="问题说明"
            required
            error={errors.description}
            hint="请客观描述具体问题，不要只写“违规”“垃圾”“请处理”。"
          >
            <textarea
              id="report-description"
              className={`${INPUT_CLASS} min-h-[120px] resize-y`}
              value={form.description}
              onChange={(e) => update('description', e.target.value)}
              aria-invalid={!!errors.description}
              aria-describedby={
                errors.description
                  ? 'report-description-error report-description-hint'
                  : 'report-description-hint'
              }
              maxLength={1000}
              rows={5}
              required
            />
            <p className="text-muted-foreground text-right text-xs" aria-hidden="true">
              {form.description.length}/1000
            </p>
          </Field>

          <Field
            id="report-evidence_url"
            label="证据链接（选填）"
            error={errors.evidence_url}
            hint="可提供网盘、截图或原始页面链接。请勿在公开表单中提交身份证、住址、电话号码等敏感材料。"
          >
            <textarea
              id="report-evidence_url"
              className={`${INPUT_CLASS} min-h-[70px] resize-y`}
              value={form.evidence_url}
              onChange={(e) => update('evidence_url', e.target.value)}
              aria-invalid={!!errors.evidence_url}
              aria-describedby={
                errors.evidence_url
                  ? 'report-evidence_url-error report-evidence_url-hint'
                  : 'report-evidence_url-hint'
              }
              maxLength={1000}
              rows={2}
            />
          </Field>

          <Field
            id="report-contact_email"
            label="联系邮箱（选填）"
            error={errors.contact_email}
            hint="选填，用于补充材料和接收处理结果。"
          >
            <input
              id="report-contact_email"
              type="email"
              inputMode="email"
              autoComplete="email"
              className={INPUT_CLASS}
              value={form.contact_email}
              onChange={(e) => update('contact_email', e.target.value)}
              aria-invalid={!!errors.contact_email}
              aria-describedby={
                errors.contact_email
                  ? 'report-contact_email-error report-contact_email-hint'
                  : 'report-contact_email-hint'
              }
              maxLength={320}
            />
          </Field>

          <details id="report-rules" className="border-border bg-muted/30 group rounded-lg border">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
              <span>《评论举报规则》</span>
              <ChevronDown
                className="report-chevron text-muted-foreground size-4 shrink-0 transition-transform duration-200"
                aria-hidden="true"
              />
            </summary>
            <div className="border-border text-muted-foreground space-y-4 border-t px-4 py-4 text-sm leading-6">
              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">一、受理范围</h3>
                <p>本表单仅受理本站评论区中发布的内容，包括：</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>违反法律法规或公序良俗的内容；</li>
                  <li>垃圾广告、引流、诈骗、赌博、色情低俗等内容；</li>
                  <li>辱骂、人身攻击、骚扰、威胁等内容；</li>
                  <li>泄露他人隐私、个人信息或敏感信息的内容；</li>
                  <li>侵犯著作权、商标权、名誉权、肖像权、隐私权等合法权益的内容；</li>
                  <li>其他明显违反本站评论规范的内容。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">二、不受理范围</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>仅因不同意他人观点而进行的举报；</li>
                  <li>本站评论区之外的内容；</li>
                  <li>无法定位到具体评论的举报；</li>
                  <li>明显缺乏事实依据、重复提交或批量刷单式举报；</li>
                  <li>要求删除合法批评、正常讨论或不同意见的举报。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">三、举报材料</h3>
                <p>举报人应提供：</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>评论所在页面的准确 URL；</li>
                  <li>被举报评论的原文、评论 ID、楼层或作者信息；</li>
                  <li>对违规或侵权事实的具体说明；</li>
                  <li>与举报内容相关的证据链接。</li>
                </ol>
                <p>
                  涉及著作权、商标权等正式权利投诉的，举报人应说明权利人和代理人身份，并提供权属证明、授权文件和侵权比对材料。正式法律通知请发送至{' '}
                  <a
                    className="text-primary underline-offset-4 hover:underline"
                    href="mailto:orderchaos@ordchaos.com"
                  >
                    orderchaos@ordchaos.com
                  </a>
                  ，不要在本表单中提交身份证件扫描件。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">四、处理流程</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>收到举报后，我们会在 3 个工作日内进行初步查看；</li>
                  <li>对材料不完整的举报，可能通过联系邮箱要求补充；</li>
                  <li>
                    对符合要求的举报，我们会根据情况采取隐藏、删除、断开链接、限制账号等措施；
                  </li>
                  <li>对复杂或需要进一步核实的举报，处理时间可能延长；</li>
                  <li>处理结果通常通过举报人留下的邮箱或提交记录反馈。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">五、恶意举报与滥用</h3>
                <p>举报应当真实、善意、有事实依据。以下行为可能被拒绝处理，并视情况限制提交：</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>明知内容不违规仍反复举报；</li>
                  <li>伪造材料、冒用他人身份或权利人身份；</li>
                  <li>批量提交、重复提交、恶意占用处理资源；</li>
                  <li>利用举报打击正常批评、竞争对象或其他用户；</li>
                  <li>其他明显滥用举报机制的行为。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">六、隐私与信息安全</h3>
                <p>举报信息仅用于核验、处理、回复和安全审计，不对外公开。</p>
                <p>
                  举报数据存储于本站自建的 rform
                  表单服务，仅限有处理权限的人员访问；详细处理规则见《个人信息处理说明》。
                </p>
                <p>
                  请勿在举报内容或证据链接中主动提交与处理无关的身份证号、住址、电话号码、银行卡号等敏感信息。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">七、反通知与申诉</h3>
                <p>
                  被处理的评论作者如认为内容不构成违规或侵权，可发送邮件至{' '}
                  <a
                    className="text-primary underline-offset-4 hover:underline"
                    href="mailto:orderchaos@ordchaos.com"
                  >
                    orderchaos@ordchaos.com
                  </a>
                  。
                </p>
                <p>邮件标题建议：举报投诉反通知 + 申诉人姓名 + 申诉事由</p>
                <p>请在正文说明申诉理由，并附相关证明材料。我们会在核实后依法依规处理。</p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">八、规则变更</h3>
                <p>本规则可能根据实际运营和法律法规要求更新。更新后的规则自公布之日起生效。</p>
                <p>
                  本规则不构成法律意见。涉及正式法律争议的，请咨询专业律师或通过正式法律途径处理。
                </p>
              </section>
            </div>
          </details>

          <details
            id="report-privacy"
            className="border-border bg-muted/30 group rounded-lg border"
          >
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 text-sm font-medium">
              <span>《个人信息处理说明》</span>
              <ChevronDown
                className="report-chevron text-muted-foreground size-4 shrink-0 transition-transform duration-200"
                aria-hidden="true"
              />
            </summary>
            <div className="border-border text-muted-foreground space-y-4 border-t px-4 py-4 text-sm leading-6">
              <p>本表单由本站用于处理评论举报。</p>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">一、收集的信息</h3>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>举报类型；</li>
                  <li>评论所在页面 URL；</li>
                  <li>被举报评论内容或评论定位信息；</li>
                  <li>举报人身份类型；</li>
                  <li>举报说明；</li>
                  <li>证明材料链接；</li>
                  <li>联系邮箱（如填写）；</li>
                  <li>提交时的 IP 地址、User-Agent 和提交时间；</li>
                  <li>举报提交编号；</li>
                  <li>人机验证结果（用于确认提交者为真人，不用于广告追踪）。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">二、使用目的</h3>
                <p>上述信息仅用于：</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>核验举报内容；</li>
                  <li>定位和处理评论；</li>
                  <li>与举报人沟通补充材料；</li>
                  <li>处理申诉和反通知；</li>
                  <li>生成举报编号并向举报人反馈处理结果；</li>
                  <li>安全审计、防刷和滥用防范。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">三、保存期限</h3>
                <p>
                  举报记录原则上保存 180
                  天。法律法规另有要求，或举报仍在处理、申诉、争议解决过程中的，保存期限相应延长。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">四、共享与委托处理</h3>
                <p>
                  举报信息不会公开，也不会出售。举报数据存储于本站自建的 rform
                  表单服务（statistics.ordchaos.com），仅限有处理权限的人员访问；邮件通知由邮件服务商发送。
                </p>
                <p>除以下情况外，不向第三方提供：</p>
                <ol className="list-decimal space-y-1 pl-5">
                  <li>为处理举报所必需的邮件服务商；</li>
                  <li>法律法规要求或有权机关依法要求；</li>
                  <li>为保护本站、用户或公众的合法权益所必需。</li>
                </ol>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">五、权利</h3>
                <p>
                  你可以通过{' '}
                  <a
                    className="text-primary underline-offset-4 hover:underline"
                    href="mailto:orderchaos@ordchaos.com"
                  >
                    orderchaos@ordchaos.com
                  </a>{' '}
                  联系，申请查询、更正或删除与本举报相关的个人信息。法律法规要求保留或处理中的信息除外。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">六、安全</h3>
                <p>
                  举报信息仅限有处理权限的人员访问。公开表单使用 Cap
                  验证、限流和访问控制减少滥用；提交与查询均通过 HTTPS 传输。
                </p>
              </section>

              <section className="space-y-2">
                <h3 className="text-foreground font-semibold">七、人机验证</h3>
                <p>
                  本表单使用本站自建的 Cap
                  进行人机验证，用于区分真实用户与自动化提交，不接入第三方广告或追踪服务。验证令牌仅用于本次提交校验，不用于广告画像。
                </p>
              </section>
            </div>
          </details>

          <div className="border-border bg-muted/20 flex items-start gap-3 rounded-lg border p-4">
            <input
              id="report-consent"
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="border-input text-primary focus-visible:ring-ring mt-1 size-4 shrink-0 rounded border focus-visible:ring-2 focus-visible:outline-none"
            />
            <label htmlFor="report-consent" className="text-sm leading-6">
              我已阅读并同意
              <button
                type="button"
                onClick={() => reveal('report-rules')}
                className="text-primary underline-offset-4 hover:underline"
              >
                《评论举报规则》
              </button>
              和
              <button
                type="button"
                onClick={() => reveal('report-privacy')}
                className="text-primary underline-offset-4 hover:underline"
              >
                《个人信息处理说明》
              </button>
              。我承诺举报内容真实、材料合法，愿意配合核实；我知道恶意举报、重复举报或滥用举报可能被拒绝，并可能限制后续提交。
            </label>
          </div>

          <button type="submit" className="sr-only" tabIndex={-1} aria-hidden="true">
            提交举报
          </button>

          <div className="space-y-2">
            <h3 className="text-sm font-medium">人机验证</h3>
            <ReportCap
              resetKey={capResetKey}
              onToken={(token) => {
                setCapToken(token);
                setCapSolved(true);
                setError('');
              }}
            />
            <p className="text-muted-foreground text-xs" aria-live="polite">
              {capSolved ? '已完成验证，可以提交举报。' : '请完成上方人机验证。'}
            </p>
          </div>
        </form>
      )}
    </Modal>
  );
}
