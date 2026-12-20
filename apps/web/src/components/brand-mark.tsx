import { ShieldCheck } from 'lucide-react';
import { APP_NAME } from '@guardian/shared';

export function BrandMark({
  compact = false,
  subtitle,
}: {
  compact?: boolean;
  subtitle?: string;
}) {
  return (
    <div className="inline-flex items-center gap-2.5">
      <span
        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-[var(--accent)] text-white shadow-sm"
        aria-hidden="true"
      >
        <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={2} />
      </span>
      {!compact ? (
        <div className="leading-tight">
          <div className="text-[15px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
            {APP_NAME}
          </div>
          {subtitle ? (
            <div className="text-[11px] font-medium text-[var(--text-secondary)]">
              {subtitle}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
