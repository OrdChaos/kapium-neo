import { useEffect, useRef, useState } from 'react';
import { loadCapWidget } from '@/lib/artalk/cap';
import { cn } from '@/lib/utils';

interface CapCaptchaProps {
  endpoint: string;
  keyId: string;
  /** 验证通过后回调，失败时抛出错误以触发组件重置 */
  onToken: (token: string) => Promise<void>;
  className?: string;
  /** 服务端不要求验证时，直接把 widget 置为“你是真人”状态（不发请求） */
  solved?: boolean;
  /** widget 已挂载（脚本与元素都就绪） */
  onReady?: () => void;
  /** widget 加载失败，调用方可以结束加载动画 */
  onError?: () => void;
}

interface CapWidgetElement extends HTMLElement {
  reset?: () => void;
  updateUI?: (state: string, text: string, disabled?: boolean) => void;
}

interface CapSolveDetail {
  token?: string;
}

interface CapErrorDetail {
  message?: string;
}

export default function CapCaptcha({
  endpoint,
  keyId,
  onToken,
  className,
  solved = false,
  onReady,
  onError,
}: CapCaptchaProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const onTokenRef = useRef(onToken);
  const onReadyRef = useRef(onReady);
  const onErrorRef = useRef(onError);
  const widgetRef = useRef<CapWidgetElement | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    onReadyRef.current = onReady;
    onErrorRef.current = onError;
  }, [onReady, onError]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let cancelled = false;
    setReady(false);
    setError('');

    const handleSolve = async (event: Event) => {
      const token = (event as CustomEvent<CapSolveDetail>).detail?.token;
      if (!token) return;

      setError('');
      try {
        await onTokenRef.current(token);
      } catch {
        setError('验证失败，请重试');
        widgetRef.current?.reset?.();
      }
    };

    const handleError = (event: Event) => {
      const detail = (event as CustomEvent<CapErrorDetail>).detail;
      setError(detail?.message || '验证码加载失败，请重试');
      onErrorRef.current?.();
    };

    loadCapWidget(endpoint)
      .then(() => {
        if (cancelled || !containerRef.current) return;

        const widget = document.createElement('cap-widget') as CapWidgetElement;
        if (!solved) {
          widget.setAttribute('data-cap-api-endpoint', `${endpoint.replace(/\/+$/, '')}/${keyId}/`);
        }
        // Cap 的语言键是小写完整标签（如 zh-cn / en），传 "zh" 会回退到英文
        const lang = (document.documentElement.lang || 'zh-CN').toLowerCase();
        widget.setAttribute('data-cap-lang', lang);

        widget.addEventListener('solve', handleSolve);
        widget.addEventListener('error', handleError);

        containerRef.current.replaceChildren(widget);
        widgetRef.current = widget;
        setReady(true);
        onReadyRef.current?.();

        if (solved) {
          // 没有 api-endpoint，widget 不会去请求 challenge/redeem
          requestAnimationFrame(() => {
            if (!cancelled) widget.updateUI?.('done', '你是真人', true);
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('验证码加载失败，请检查网络');
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
      const widget = widgetRef.current;
      if (widget) {
        widget.removeEventListener('solve', handleSolve);
        widget.removeEventListener('error', handleError);
        widget.remove();
      }
      widgetRef.current = null;
    };
  }, [endpoint, keyId, solved]);

  return (
    <div className={cn('flex w-full max-w-[260px] flex-col items-end gap-1', className)}>
      <div ref={containerRef} className="w-full" />
      {!ready && !error && <span className="text-muted-foreground text-xs">验证码加载中…</span>}
      {error && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
