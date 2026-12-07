import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { cn } from '@/lib/utils';

const SIZES = {
  sm: 'max-w-sm',
  md: 'max-w-xl',
  lg: 'max-w-3xl',
  xl: 'max-w-5xl',
} as const;

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

let scrollLocks = 0;
let previousOverflow = '';

function lockScroll() {
  if (scrollLocks === 0) {
    previousOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
  }
  scrollLocks += 1;
}

function unlockScroll() {
  scrollLocks = Math.max(0, scrollLocks - 1);
  if (scrollLocks === 0) {
    document.documentElement.style.overflow = previousOverflow;
  }
}

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  /** 无 title 时的无障碍名称 */
  label?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: keyof typeof SIZES;
  /** 顶部对齐更适合长表单/搜索结果，居中更适合小弹窗 */
  placement?: 'center' | 'top';
  className?: string;
  bodyClassName?: string;
  initialFocusRef?: React.RefObject<HTMLElement | null>;
  closeLabel?: string;
}

export default function Modal({
  open,
  onClose,
  title,
  label,
  children,
  footer,
  size = 'md',
  placement = 'center',
  className,
  bodyClassName,
  initialFocusRef,
  closeLabel = '关闭',
}: ModalProps) {
  const [mounted, setMounted] = useState(false);
  const [visible, setVisible] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const backdropGuardedRef = useRef(false);
  const titleId = useId();

  // 保留关闭动画：先淡出再卸载
  useEffect(() => {
    if (open) {
      setMounted(true);
      const raf = requestAnimationFrame(() => requestAnimationFrame(() => setVisible(true)));
      return () => cancelAnimationFrame(raf);
    }

    setVisible(false);
    const timer = window.setTimeout(() => setMounted(false), 180);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    lockScroll();
    return () => unlockScroll();
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const target = event.target as Element | null;
        if (
          target?.closest?.('[data-radix-popper-content-wrapper], [role="listbox"], [role="menu"]')
        ) {
          return;
        }
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // 打开时聚焦初始元素，关闭时归还焦点
  useEffect(() => {
    if (!open || !mounted) return;
    const previous = document.activeElement as HTMLElement | null;
    const raf = requestAnimationFrame(() => {
      const target =
        initialFocusRef?.current ??
        panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ??
        panelRef.current;
      target?.focus();
    });

    return () => {
      cancelAnimationFrame(raf);
      previous?.focus?.();
    };
  }, [open, mounted, initialFocusRef]);

  if (!mounted || typeof document === 'undefined') return null;

  const handlePanelKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Tab' || !panelRef.current) return;
    const nodes = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
      (node) => node.offsetParent !== null || node.getClientRects().length > 0,
    );
    if (nodes.length === 0) return;

    const first = nodes[0];
    const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return createPortal(
    <div
      className={cn(
        'fixed inset-0 z-[80] flex h-dvh justify-center overflow-hidden overscroll-contain px-4 py-4',
        placement === 'top' ? 'items-start pt-16 sm:pt-24' : 'items-center',
        '[@media(max-height:520px)]:pt-4 [@media(max-height:520px)]:pb-4',
      )}
      role="dialog"
      aria-modal="true"
      aria-labelledby={title ? titleId : undefined}
      aria-label={!title ? label : undefined}
    >
      <div
        className={cn(
          'fixed inset-0 bg-black/40 backdrop-blur-sm transition-opacity duration-200',
          visible ? 'opacity-100' : 'opacity-0',
        )}
        onPointerDownCapture={() => {
          backdropGuardedRef.current = Boolean(
            document.querySelector(
              '[data-radix-popper-content-wrapper], [role="listbox"], [role="menu"]',
            ),
          );
        }}
        onClick={() => {
          if (backdropGuardedRef.current) {
            backdropGuardedRef.current = false;
            return;
          }
          onClose();
        }}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        onKeyDown={handlePanelKeyDown}
        className={cn(
          'border-border bg-card relative z-[80] flex w-full min-w-0 flex-col overflow-hidden rounded-xl border shadow-2xl transition-all duration-200 outline-none',
          placement === 'top'
            ? 'max-h-[calc(100dvh-8rem)] sm:max-h-[calc(100dvh-12rem)] [@media(max-height:520px)]:max-h-[calc(100dvh-2rem)]'
            : 'max-h-full',
          visible ? 'scale-100 opacity-100' : 'scale-95 opacity-0',
          SIZES[size],
          className,
        )}
      >
        {(title || label) && (
          <div className="border-border flex shrink-0 items-center justify-between gap-4 border-b p-4 sm:p-6">
            {title ? (
              <h2 id={titleId} className="text-lg font-semibold tracking-tight">
                {title}
              </h2>
            ) : (
              <span className="sr-only">{label}</span>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ring-offset-background hover:text-foreground text-muted-foreground focus-visible:ring-ring rounded-sm opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
              aria-label={closeLabel}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        <div
          data-modal-body
          className={cn('flex min-h-0 flex-1 flex-col overflow-y-auto p-4 sm:p-6', bodyClassName)}
        >
          {children}
        </div>

        {footer && (
          <div className="border-border flex shrink-0 flex-wrap items-center justify-end gap-2 border-t p-4 sm:p-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
