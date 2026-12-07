import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export default function ReportAccordion({
  id,
  title,
  open,
  onOpenChange,
  children,
}: {
  id: string;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  const contentId = `${id}-content`;

  return (
    <div id={id} className="border-border bg-muted/30 rounded-lg border">
      <button
        id={`${id}-button`}
        type="button"
        aria-expanded={open}
        aria-controls={contentId}
        onClick={() => onOpenChange(!open)}
        className="focus-visible:ring-ring flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg px-4 py-3 text-left text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:outline-none"
      >
        <span>{title}</span>
        <ChevronDown
          className={cn(
            'text-muted-foreground size-4 shrink-0 transition-transform duration-200',
            open && 'rotate-180',
          )}
          aria-hidden="true"
        />
      </button>
      <div
        className={cn(
          'grid transition-all duration-200 ease-out',
          open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
        )}
      >
        <div className="overflow-hidden">
          <div id={contentId} role="region" aria-labelledby={`${id}-button`} inert={!open}>
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
