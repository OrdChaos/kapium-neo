import * as React from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { Check, ChevronDown } from 'lucide-react';

import { cn } from '@/lib/utils';

interface SelectContextValue {
  value: string;
  onValueChange: (value: string) => void;
  open: boolean;
  setOpen: (open: boolean) => void;
  triggerRef: React.MutableRefObject<HTMLButtonElement | null>;
  triggerId: string;
}

const SelectContext = React.createContext<SelectContextValue | null>(null);

function useSelect() {
  const context = React.useContext(SelectContext);
  if (!context) {
    throw new Error('Select components must be used within <Select>');
  }
  return context;
}

function composeRefs<T>(...refs: Array<React.Ref<T> | undefined>): React.RefCallback<T> {
  return (node) => {
    for (const ref of refs) {
      if (typeof ref === 'function') ref(node);
      else if (ref) (ref as React.MutableRefObject<T | null>).current = node;
    }
  };
}

export function Select({
  value = '',
  onValueChange,
  children,
}: {
  value?: string;
  onValueChange?: (value: string) => void;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(false);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const triggerId = React.useId();

  const handleOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next) {
      requestAnimationFrame(() => triggerRef.current?.focus());
    }
  };

  return (
    <SelectContext.Provider
      value={{
        value,
        onValueChange: onValueChange ?? (() => {}),
        open,
        setOpen,
        triggerRef,
        triggerId,
      }}
    >
      <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange} modal={false}>
        {children}
      </PopoverPrimitive.Root>
    </SelectContext.Provider>
  );
}

export const SelectTrigger = React.forwardRef<
  HTMLButtonElement,
  React.ComponentPropsWithoutRef<'button'>
>(({ className, children, id, ...props }, ref) => {
  const { open, triggerId, triggerRef, setOpen } = useSelect();

  return (
    <PopoverPrimitive.Trigger asChild>
      <button
        ref={composeRefs(ref, triggerRef)}
        id={id ?? triggerId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        className={cn(
          'border-input bg-background focus-visible:ring-ring aria-invalid:border-destructive aria-invalid:ring-destructive/20 flex h-9 w-full items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
          }
        }}
        {...props}
      >
        {children}
        <ChevronDown className="size-4 shrink-0 opacity-50" aria-hidden="true" />
      </button>
    </PopoverPrimitive.Trigger>
  );
});

SelectTrigger.displayName = 'SelectTrigger';

export function SelectValue({
  placeholder,
  className,
}: {
  placeholder?: React.ReactNode;
  className?: string;
}) {
  const { value } = useSelect();

  return (
    <span
      className={cn('line-clamp-1 flex-1 text-left', !value && 'text-muted-foreground', className)}
    >
      {value || placeholder}
    </span>
  );
}

export function SelectContent({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  const { open, setOpen, triggerId } = useSelect();
  const [mounted, setMounted] = React.useState(open);
  const listRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (open) {
      setMounted(true);
      return;
    }
    const timer = window.setTimeout(() => setMounted(false), 160);
    return () => window.clearTimeout(timer);
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const raf = requestAnimationFrame(() => {
      const list = listRef.current;
      const selected = list?.querySelector<HTMLElement>('[data-selected="true"]');
      const first = list?.querySelector<HTMLElement>('[role="option"]');
      (selected ?? first)?.focus();
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!mounted) return null;

  return (
    <PopoverPrimitive.Portal forceMount>
      <PopoverPrimitive.Content
        forceMount
        side="bottom"
        align="start"
        sideOffset={4}
        collisionPadding={8}
        className={cn(
          'bg-popover text-popover-foreground z-[90] min-w-[8rem] overflow-hidden rounded-md border p-1 shadow-md outline-none',
          'w-[var(--radix-popover-trigger-width)]',
          'max-h-[min(20rem,var(--radix-popover-content-available-height))] overflow-y-auto',
          'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2',
          'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:pointer-events-none',
          className,
        )}
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        <div
          ref={listRef}
          id={`${triggerId}-listbox`}
          role="listbox"
          aria-label="选项"
          tabIndex={-1}
          className="outline-none"
          onKeyDown={(event) => {
            const list = listRef.current;
            if (!list) return;
            const options = [...list.querySelectorAll<HTMLElement>('[role="option"]')];
            if (options.length === 0) return;
            const current = options.indexOf(document.activeElement as HTMLElement);
            const focusAt = (index: number) => {
              options[(index + options.length) % options.length]?.focus();
            };

            switch (event.key) {
              case 'ArrowDown':
                event.preventDefault();
                focusAt(current + 1);
                break;
              case 'ArrowUp':
                event.preventDefault();
                focusAt(current - 1);
                break;
              case 'Home':
                event.preventDefault();
                focusAt(0);
                break;
              case 'End':
                event.preventDefault();
                focusAt(options.length - 1);
                break;
              case 'Tab':
                setOpen(false);
                break;
            }
          }}
        >
          {children}
        </div>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}

export function SelectItem({
  value,
  children,
  className,
}: {
  value: string;
  children: React.ReactNode;
  className?: string;
}) {
  const { value: selectedValue, onValueChange, setOpen } = useSelect();
  const isSelected = selectedValue === value;

  return (
    <button
      type="button"
      role="option"
      aria-selected={isSelected}
      data-selected={isSelected ? 'true' : undefined}
      tabIndex={-1}
      onClick={() => {
        onValueChange(value);
        setOpen(false);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onValueChange(value);
          setOpen(false);
        }
      }}
      className={cn(
        'hover:bg-accent hover:text-accent-foreground focus:bg-accent focus:text-accent-foreground relative flex w-full cursor-default items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-left text-sm outline-none',
        className,
      )}
    >
      <span className="absolute right-2 flex size-3.5 items-center justify-center">
        {isSelected && <Check className="size-4" />}
      </span>
      <span className="line-clamp-1">{children}</span>
    </button>
  );
}
