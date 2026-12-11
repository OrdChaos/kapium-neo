import { useEffect, useRef, useState } from 'react';
import { loadCapWidget } from '@/lib/artalk/cap';
import { RformClient } from '@/lib/rform/client';
import { getFormMeta } from '@/lib/rform/forms';
import { rformConfig } from '@/config/rform';
import type { RformChallenge } from '@/lib/rform/types';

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
  const [challenge, setChallenge] = useState<RformChallenge | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  // 举报表单的 Cap endpoint 与评论系统共用 rform 配置，从表单详情动态获取。
  useEffect(() => {
    let cancelled = false;
    const client = new RformClient({ apiBase: rformConfig.apiBase });

    getFormMeta(client, rformConfig.reportFormSlug)
      .then((meta) => {
        if (cancelled) return;
        if (!meta.challenge?.available || !meta.challenge.endpoint) {
          setError('人机验证服务当前不可用，请稍后重试');
          return;
        }
        setChallenge(meta.challenge);
      })
      .catch(() => {
        if (!cancelled) setError('人机验证配置加载失败，请稍后重试');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!challenge) return;

    let cancelled = false;
    setError('');
    setReady(false);

    let scriptBase: string;
    try {
      scriptBase = new URL(challenge.endpoint).origin;
    } catch {
      setError('人机验证配置无效，请稍后重试');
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
        if (!cancelled) setError('人机验证加载失败，请检查网络后重试');
      });

    return () => {
      cancelled = true;
      widgetRef.current?.remove();
      widgetRef.current = null;
    };
  }, [challenge, resetKey]);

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
