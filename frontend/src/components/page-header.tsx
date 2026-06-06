import { type ReactNode } from 'react';
import { type LucideIcon } from 'lucide-react';

export function PageHeader({
  title,
  description,
  action,
  icon: Icon,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="mb-8">
      {Icon && (
        <Icon
          aria-hidden
          strokeWidth={0.75}
          className="pointer-events-none fixed -bottom-8 -right-8 -z-10 h-64 w-64 text-primary/[0.05] sm:h-80 sm:w-80"
        />
      )}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border/60 pb-5">
        <div className="animate-rise">
          <h1 className="font-display text-3xl font-semibold tracking-tight text-balance">
            {title}
          </h1>
          {description && (
            <p className="mt-1.5 max-w-prose text-sm text-muted-foreground">
              {description}
            </p>
          )}
        </div>
        {action && <div className="animate-rise">{action}</div>}
      </div>
    </div>
  );
}
