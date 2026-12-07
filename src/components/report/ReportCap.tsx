import { useEffect, useRef, useState } from 'react';
import { loadCapWidget } from '@/lib/artalk/cap';
import { CAP_API_ENDPOINT, CAP_ENDPOINT } from '@/lib/report/constants';

/** 举报表单专用 Cap 组件：solve 时向外抛 token，失败时提示 */
export default function ReportCap({
  resetKey,
  onToken,
}: {
  resetKey: number;
  onToken: (token: string) => void;
}) {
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
