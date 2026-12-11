import { useEffect, useRef, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import Modal from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import ReportCap from '@/components/report/ReportCap';
import ReportRules from '@/components/report/ReportRules';
import ReportPrivacy from '@/components/report/ReportPrivacy';
import {
  EMPTY_REPORT_FORM,
  REPORTER_ROLES,
  REPORT_API_URL,
  REPORT_INPUT_CLASS,
  REPORT_TYPES,
  type ReportFieldErrors,
  type ReportFormState,
} from '@/lib/report/constants';
import { validateReportForm } from '@/lib/report/validation';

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
  const [form, setForm] = useState<ReportFormState>(EMPTY_REPORT_FORM);
  const [errors, setErrors] = useState<ReportFieldErrors>({});
  const [consent, setConsent] = useState(false);
  const [capToken, setCapToken] = useState('');
  const [capSolved, setCapSolved] = useState(false);
  const [capResetKey, setCapResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successId, setSuccessId] = useState<string | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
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
      setRulesOpen(false);
      setPrivacyOpen(false);
      setCapToken('');
      setCapSolved(false);
      setCapResetKey((key) => key + 1);
      setForm({
        ...EMPTY_REPORT_FORM,
        target_url: detail.targetUrl || `${window.location.origin}${window.location.pathname}`,
        comment_ref: (detail.commentRef ?? '').slice(0, 1000),
      });
    };

    window.addEventListener('open-comment-report', handleOpen);
    return () => window.removeEventListener('open-comment-report', handleOpen);
  }, []);

  const update = (key: keyof ReportFormState, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const reveal = (id: string) => {
    if (id === 'report-rules') setRulesOpen(true);
    if (id === 'report-privacy') setPrivacyOpen(true);

    // 只滚动弹窗内容区，避免整页/卡片被 scrollIntoView 带偏
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        const el = document.getElementById(id);
        const body = el?.closest<HTMLElement>('[data-modal-body]');
        if (!el || !body) return;
        const top =
          el.getBoundingClientRect().top - body.getBoundingClientRect().top + body.scrollTop;
        body.scrollTo({ top, behavior: 'smooth' });
      });
    });
  };

  const resetCap = () => {
    setCapToken('');
    setCapSolved(false);
    setCapResetKey((key) => key + 1);
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    if (!consent) {
      setError('请先阅读并勾选同意声明');
      return;
    }

    const nextErrors = validateReportForm(form);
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
      const res = await fetch(REPORT_API_URL, {
        method: 'POST',
        credentials: 'omit',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        id?: string;
        code?: string;
        field?: string;
        error?: string;
      };

      if (res.ok && data.ok) {
        setSuccessId(String(data.id ?? ''));
        return;
      }

      const apiCode = typeof data.code === 'string' ? data.code : '';
      const apiError = typeof data.error === 'string' ? data.error : '';

      if (apiCode === 'captcha_failed' || apiError === 'captcha_failed') {
        setError('人机验证失败，请重新完成验证后提交');
      } else if (apiCode === 'captcha_unavailable') {
        setError('人机验证服务暂时不可用，请稍后重试');
      } else if (res.status === 429 || apiCode === 'rate_limited') {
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
            请保留此编号。如需咨询处理结果或补充材料，请发送邮件至{' '}
            <a
              className="text-primary underline-offset-4 hover:underline"
              href="mailto:orderchaos@ordchaos.com"
            >
              orderchaos@ordchaos.com
            </a>
            ，并在邮件中注明该编号。
          </p>
        </div>
      ) : (
        <form id="comment-report-form" className="space-y-5" onSubmit={handleSubmit} noValidate>
          <p className="text-muted-foreground text-sm leading-6">
            本表单仅受理本站评论区中的违法违规、垃圾广告、人身攻击、隐私泄露及侵权内容。
          </p>
          <p className="text-muted-foreground text-sm leading-6">
            举报前请先阅读
            <button
              type="button"
              onClick={() => reveal('report-rules')}
              className="text-primary underline-offset-4 hover:underline"
            >
              《评论举报规则》
            </button>
            。请提供能够准确定位评论的页面链接和必要说明。恶意举报、重复举报和明显缺乏依据的举报可能被拒绝，并限制后续提交。
          </p>
          <p className="text-muted-foreground text-sm leading-6">
            提交成功后会生成举报编号，请留存；如需咨询处理结果或补充材料，请通过邮件联系。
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
              className={REPORT_INPUT_CLASS}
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
              className={`${REPORT_INPUT_CLASS} min-h-[88px] resize-y`}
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
              className={`${REPORT_INPUT_CLASS} min-h-[120px] resize-y`}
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
            hint="若提供图像、文件等证据，请将图像上传至百度网盘或夸克网盘，分享后在此处提供链接。请勿在此处提交身份证、住址、电话号码等隐私内容。"
          >
            <textarea
              id="report-evidence_url"
              className={`${REPORT_INPUT_CLASS} min-h-[70px] resize-y`}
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
            hint="用于补充材料和接收处理结果。"
          >
            <input
              id="report-contact_email"
              type="email"
              inputMode="email"
              autoComplete="email"
              className={REPORT_INPUT_CLASS}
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

          <ReportRules open={rulesOpen} onOpenChange={setRulesOpen} />
          <ReportPrivacy open={privacyOpen} onOpenChange={setPrivacyOpen} />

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
