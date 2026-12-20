'use client';

import { Laptop, Monitor, Smartphone, TabletSmartphone } from 'lucide-react';
import type { DevicePlatform } from '@guardian/shared';

export function PlatformIcon({
  platform,
  className = 'h-5 w-5',
}: {
  platform: DevicePlatform;
  className?: string;
}) {
  switch (platform) {
    case 'android':
      return <TabletSmartphone className={className} strokeWidth={1.75} />;
    case 'ios':
      return <Smartphone className={className} strokeWidth={1.75} />;
    case 'macos':
      return <Laptop className={className} strokeWidth={1.75} />;
    case 'windows':
    case 'web':
    default:
      return <Monitor className={className} strokeWidth={1.75} />;
  }
}

export function StatusBadge({
  tone = 'neutral',
  dot = false,
  children,
}: {
  tone?: 'neutral' | 'accent' | 'success' | 'warning' | 'danger';
  dot?: boolean;
  children: React.ReactNode;
}) {
  const styles: Record<string, string> = {
    neutral: 'bg-[var(--surface-muted)] text-[var(--text-secondary)]',
    accent: 'bg-[var(--accent-soft)] text-[var(--accent)]',
    success: 'bg-[var(--success-soft)] text-[var(--success)]',
    warning: 'bg-[var(--warning-soft)] text-[var(--warning)]',
    danger: 'bg-[var(--danger-soft)] text-[var(--danger)]',
  };

  const dotColors: Record<string, string> = {
    neutral: 'bg-[var(--text-tertiary)]',
    accent: 'bg-[var(--accent)]',
    success: 'bg-[var(--success)]',
    warning: 'bg-[var(--warning)]',
    danger: 'bg-[var(--danger)]',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ${styles[tone]}`}
    >
      {dot ? (
        <span
          className={`h-1.5 w-1.5 rounded-full ${dotColors[tone]} ${
            tone === 'success' || tone === 'danger' ? 'animate-live-dot' : ''
          }`}
        />
      ) : null}
      {children}
    </span>
  );
}

export function ToggleSwitch({
  checked,
  onChange,
  label,
  disabled = false,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-[30px] w-[50px] shrink-0 items-center rounded-full p-[3px] transition-colors duration-200 ${
        checked ? 'bg-[var(--success)]' : 'bg-[var(--border-strong)]'
      } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
    >
      <span
        className={`h-[24px] w-[24px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.2)] transition-transform duration-200 ${
          checked ? 'translate-x-[20px]' : 'translate-x-0'
        }`}
      />
    </button>
  );
}

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-[15px] text-[var(--text-secondary)]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="flex items-center gap-2.5">{action}</div> : null}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="g-card flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-secondary)]">
        {icon}
      </div>
      <h3 className="text-[16px] font-semibold text-[var(--text-primary)]">{title}</h3>
      <p className="mt-1.5 max-w-md text-[14px] text-[var(--text-secondary)]">{description}</p>
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}
