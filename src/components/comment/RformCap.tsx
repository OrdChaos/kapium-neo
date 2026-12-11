import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { loadCapWidget } from '@/lib/artalk/cap';
import type { RformChallenge } from '@/lib/rform';

/** rform 表单的 Cap 组件：challenge 来自 GET /api/forms/{slug} */
export default function RformCap({
  challenge,
  resetKey,
  onToken,
  className,
}: {
  challenge: RformChallenge | null;
  resetKey: number;
  onToken: (token: string) => void;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<HTMLElement | null>(null);
  const onTokenRef = useRef(onToken);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const container = containerRef.current;
    if (!challenge) return;
    if (!challenge.available || !challenge.endpoint) {
      setError('人机验证服务当前不可用');
      return;
    }

    let cancelled = false;
    setError('');
    setReady(false);

    let scriptBase: string;
    try {
      scriptBase = new URL(challenge.endpoint).origin;
    } catch {
      setError('人机验证配置无效');
      return;
    }

    loadCapWidget(scriptBase)
      .then(() => {
        if (cancelled || !containerRef.current) return;

        const widget = document.createElement('cap-widget');
        widget.setAttribute('data-cap-api-endpoint', challenge.endpoint);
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
        if (!cancelled) setError('人机验证加载失败，请检查网络');
      });

    return () => {
      cancelled = true;
      widgetRef.current?.remove();
      widgetRef.current = null;
    };
  }, [challenge, resetKey]);

  return (
    <div className={cn('flex w-full flex-col items-end gap-1', className)}>
      <div ref={containerRef} className="min-h-[58px] w-full max-w-[260px]" />
      {!challenge && <span className="text-muted-foreground text-xs">验证码配置加载中…</span>}
      {challenge && !ready && !error && (
        <span className="text-muted-foreground text-xs">验证码加载中…</span>
      )}
      {error && (
        <p className="text-destructive text-xs" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
