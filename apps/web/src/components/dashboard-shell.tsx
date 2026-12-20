'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  Camera,
  LayoutGrid,
  Lock,
  MapPin,
  MonitorUp,
  Settings,
  ShieldAlert,
  Smartphone,
  User,
} from 'lucide-react';
import { useAppData } from '@/components/app-data-provider';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

const NAV_ITEMS = [
  { href: '/overview', label: 'Overview', icon: LayoutGrid },
  { href: '/devices', label: 'My Devices', icon: Smartphone },
  { href: '/location', label: 'Live Location', icon: MapPin },
  { href: '/camera', label: 'Camera', icon: Camera },
  { href: '/screen-sharing', label: 'Screen Sharing', icon: MonitorUp },
  { href: '/activity', label: 'Activity', icon: Activity },
  { href: '/permissions', label: 'Permissions', icon: Lock },
  { href: '/settings', label: 'Settings', icon: Settings },
] as const;

const MOBILE_NAV = [
  { href: '/overview', label: 'Home', icon: LayoutGrid },
  { href: '/devices', label: 'Devices', icon: Smartphone },
  { href: '/location', label: 'Location', icon: MapPin },
  { href: '/camera', label: 'Camera', icon: Camera },
  { href: '/settings', label: 'More', icon: Settings },
] as const;

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { mode, profile, sessions, error, clearError } = useAppData();
  const activeCount = sessions.filter((s) => s.status === 'active' || s.status === 'approved').length;

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)] lg:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[252px] lg:shrink-0 lg:flex-col lg:border-r lg:border-[var(--border)] lg:bg-[var(--surface)]/80 lg:backdrop-blur-xl">
        <div className="flex h-16 items-center px-5">
          <Link href="/overview">
            <BrandMark subtitle="Parent Dashboard" />
          </Link>
        </div>

        <nav className="flex-1 space-y-1 px-3 py-3" aria-label="Primary navigation">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-[14px] font-medium transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.1 : 1.75} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[var(--border)] p-3 space-y-2">
          <Link
            href="/child"
            className="flex items-center gap-2.5 rounded-xl bg-[var(--surface-muted)] px-3 py-2.5 text-[13px] font-medium text-[var(--text-primary)] transition-colors hover:opacity-90"
          >
            <Smartphone className="h-4 w-4 text-[var(--accent)]" strokeWidth={1.9} />
            <span>Switch to Child Device View</span>
          </Link>
          <Link
            href="/profile"
            className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-[13.5px] transition-colors hover:bg-[var(--surface-muted)]"
          >
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[12px] font-semibold text-[var(--accent)]">
              {(profile?.full_name?.[0] ?? 'A').toUpperCase()}
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate font-medium text-[var(--text-primary)]">
                {profile?.full_name ?? 'Account'}
              </div>
              <div className="truncate text-[11.5px] text-[var(--text-secondary)] capitalize">
                {profile?.role ?? 'parent'} · {mode === 'supabase' ? 'Connected' : 'Preview'}
              </div>
            </div>
            <User className="h-4 w-4 text-[var(--text-tertiary)]" />
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="g-glass sticky top-0 z-20 flex h-16 items-center justify-between border-b border-[var(--border)] px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="lg:hidden">
              <Link href="/overview">
                <BrandMark compact />
              </Link>
            </div>
            {activeCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--danger-soft)] px-3 py-1 text-[12px] font-medium text-[var(--danger)]">
                <span className="h-2 w-2 rounded-full bg-[var(--danger)] animate-live-dot" />
                {activeCount} active session{activeCount > 1 ? 's' : ''}
              </span>
            ) : (
              <span className="hidden text-[13px] text-[var(--text-secondary)] sm:inline">
                All sessions require explicit device-owner approval
              </span>
            )}
          </div>
          <div className="flex items-center gap-2.5">
            <Link href="/child" className="g-btn-secondary py-1.5 px-3 text-[12.5px] lg:hidden">
              Child View
            </Link>
            <ThemeToggle />
          </div>
        </header>

        {/* Preview Notice */}
        {mode === 'preview' ? (
          <div className="border-b border-[var(--border)] bg-[var(--accent-soft)] px-4 py-2 text-[12.5px] text-[var(--text-primary)] sm:px-6 lg:px-8">
            <strong className="font-semibold">Local preview mode.</strong> Connect your Supabase URL &amp; publishable key in{' '}
            <code className="rounded bg-[var(--surface)] px-1.5 py-0.5 text-[11.5px]">apps/web/.env.local</code> for live multi-device accounts, cross-network WebRTC signaling, and database persistence.
          </div>
        ) : null}

        {error ? (
          <div className="mx-4 mt-4 flex items-center justify-between gap-3 rounded-xl bg-[var(--danger-soft)] px-4 py-2.5 text-[13px] text-[var(--danger)] sm:mx-6 lg:mx-8">
            <span className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              {error}
            </span>
            <button type="button" onClick={clearError} className="font-medium underline cursor-pointer">
              Dismiss
            </button>
          </div>
        ) : null}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8 animate-fade-up">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="g-glass fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-[var(--border)] px-2 pb-[max(env(safe-area-inset-bottom),8px)] pt-2 lg:hidden"
        aria-label="Mobile navigation"
      >
        {MOBILE_NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex flex-col items-center gap-0.5 rounded-xl px-3 py-1 text-[11px] font-medium transition-colors ${
                active ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Icon className="h-5 w-5" strokeWidth={active ? 2.2 : 1.75} />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
