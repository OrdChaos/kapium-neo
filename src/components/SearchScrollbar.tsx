import { useCallback, useEffect, useRef, useState } from 'react';

interface SearchScrollbarProps {
  /** 滚动容器，滚动条浮在它的右侧留白上，不占布局宽度 */
  targetRef: React.RefObject<HTMLElement | null>;
  /** 内容变化时重算 thumb（传结果列表或任意会变化的 key） */
  revision?: unknown;
}

interface Thumb {
  top: number;
  height: number;
  visible: boolean;
}

const MIN_THUMB_HEIGHT = 24;

/**
 * 浮层滚动条：内容溢出时才出现，覆盖在滚动容器右侧的留白上，
 * 因为不占布局空间，所以不会让列表内容左右偏移。
 */
export default function SearchScrollbar({ targetRef, revision }: SearchScrollbarProps) {
  const [thumb, setThumb] = useState<Thumb>({ top: 0, height: 0, visible: false });
  const dragRef = useRef<{ startY: number; startScrollTop: number } | null>(null);

  const syncThumb = useCallback(() => {
    const el = targetRef.current;
    if (!el) return;

    const { scrollTop, scrollHeight, clientHeight } = el;
    if (scrollHeight <= clientHeight + 1) {
      setThumb((prev) => (prev.visible ? { top: 0, height: 0, visible: false } : prev));
      return;
    }

    const height = Math.max(MIN_THUMB_HEIGHT, (clientHeight / scrollHeight) * clientHeight);
    const maxTop = clientHeight - height;
    const top = maxTop > 0 ? (scrollTop / (scrollHeight - clientHeight)) * maxTop : 0;
    setThumb({ top, height, visible: true });
  }, [targetRef]);

  // 跟随滚动与尺寸变化
  useEffect(() => {
    const el = targetRef.current;
    if (!el) return;

    el.addEventListener('scroll', syncThumb, { passive: true });
    const observer = new ResizeObserver(syncThumb);
    observer.observe(el);
    syncThumb();

    return () => {
      el.removeEventListener('scroll', syncThumb);
      observer.disconnect();
    };
  }, [targetRef, syncThumb]);

  // 结果内容变化后重算（高度可能不变但内容变了）
  useEffect(() => {
    const raf = requestAnimationFrame(syncThumb);
    return () => cancelAnimationFrame(raf);
  }, [revision, syncThumb]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = targetRef.current;
    if (!el) return;

    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startScrollTop: el.scrollTop };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = targetRef.current;
    const drag = dragRef.current;
    if (!el || !drag) return;

    const track = el.clientHeight - thumb.height;
    const distance = el.scrollHeight - el.clientHeight;
    if (track <= 0 || distance <= 0) return;

    el.scrollTop = Math.max(
      0,
      Math.min(distance, drag.startScrollTop + ((e.clientY - drag.startY) / track) * distance),
    );
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  if (!thumb.visible) return null;

  return (
    <div
      aria-hidden="true"
      className="bg-muted-foreground/40 hover:bg-muted-foreground/60 active:bg-primary/70 absolute top-0 -right-3 w-2 cursor-grab touch-none rounded-full transition-colors active:cursor-grabbing"
      style={{ height: `${thumb.height}px`, transform: `translateY(${thumb.top}px)` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    />
  );
}
