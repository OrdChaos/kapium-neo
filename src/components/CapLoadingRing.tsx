import { useEffect, useRef, useState } from 'react';

const RADIUS = 14;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

/**
 * Cap 加载中的占位卡片。
 *
 * 与 Cap 卡片同尺寸、同配色；左侧圆环与 Cap 的 checkbox 同直径（25px），
 * 进度先用缓出曲线填到 90%，加载完成后补满再交给 Cap 卡片。
 */
export default function CapLoadingRing({
  ready,
  onComplete,
}: {
  ready: boolean;
  onComplete: () => void;
}) {
  const [progress, setProgress] = useState(0);
  const progressRef = useRef(0);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    let raf = 0;
    let cancelled = false;
    const start = performance.now();
    const from = progressRef.current;

    const tick = (now: number) => {
      if (cancelled) return;

      if (!ready) {
        const elapsed = now - start;
        const target = Math.min(0.9, 0.9 * (1 - Math.exp(-elapsed / 900)));
        progressRef.current = Math.max(progressRef.current, target);
        setProgress(progressRef.current);
        raf = requestAnimationFrame(tick);
        return;
      }

      const t = Math.min(1, (now - start) / 150);
      const eased = 1 - Math.pow(1 - t, 3);
      const value = from + (1 - from) * eased;
      progressRef.current = value;
      setProgress(value);

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else if (!completedRef.current) {
        completedRef.current = true;
        onCompleteRef.current();
      }
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
    };
  }, [ready]);

  return (
    <div
      className="border-border bg-card text-foreground relative flex h-[58px] w-full items-center gap-[15px] rounded-[14px] border px-[14px] font-sans select-none"
      aria-label="正在加载人机验证"
    >
      <svg viewBox="0 0 32 32" className="size-[25px] shrink-0 -rotate-90" aria-hidden="true">
        <circle cx="16" cy="16" r={RADIUS} fill="none" stroke="var(--muted)" strokeWidth="3" />
        <circle
          cx="16"
          cy="16"
          r={RADIUS}
          fill="none"
          stroke="var(--primary)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          strokeDashoffset={CIRCUMFERENCE * (1 - progress)}
        />
      </svg>
      <span className="text-[15px] leading-normal font-medium">加载中</span>
      <span className="text-muted-foreground absolute right-[6px] bottom-[6.5px] text-xs underline underline-offset-[0.18em] opacity-80">
        Cap
      </span>
    </div>
  );
}
