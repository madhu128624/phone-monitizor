'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2, Shield, Smartphone } from 'lucide-react';
import { loginSchema, type UserRole } from '@guardian/shared';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

export function LoginForm({
  initialTab,
  initialNext,
}: {
  initialTab: UserRole;
  initialNext: string | null;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<UserRole>(initialTab);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

  function selectTab(nextTab: UserRole) {
    setActiveTab(nextTab);
    setError(null);
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('role', nextTab);
      if (nextTab === 'child') {
        nextUrl.searchParams.set('next', '/child');
      } else if (nextUrl.searchParams.get('next') === '/child') {
        nextUrl.searchParams.delete('next');
      }
      window.history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}`);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = loginSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Check your credentials.');
      return;
    }

    if (!supabase) {
      setError(
        'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local.'
      );
      return;
    }

    try {
      setLoading(true);
      const { data, error: signInErr } = await supabase.auth.signInWithPassword({
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (signInErr) {
        setError(signInErr.message);
        return;
      }

      // Check authoritative profiles.role (never editable user metadata)
      const { data: prof } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      const accountRole = prof?.role as UserRole | undefined;

      if (activeTab === 'child') {
        if (accountRole === 'parent') {
          await supabase.auth.signOut();
          setError(
            'This email is registered as a Parent account. Sign in with a separate Child account, or tap "Create Child account" below for this device.'
          );
          return;
        }
        router.replace('/child');
        router.refresh();
        return;
      }

      // Parent Login tab: never show Parent Dashboard to a Child account
      if (accountRole === 'child') {
        router.replace('/child');
        router.refresh();
        return;
      }

      router.replace(initialNext && !initialNext.startsWith('/child') ? initialNext : '/devices?add=1');
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)]">
      <header className="flex h-16 items-center justify-between px-5 sm:px-8">
        <Link href="/">
          <BrandMark />
        </Link>
        <ThemeToggle />
      </header>

      <main className="flex flex-1 items-center justify-center px-5 pb-16 pt-4">
        <div className="g-card w-full max-w-[440px] p-7 sm:p-8 animate-fade-up">
          {/* Role Switcher */}
          <div
            className="grid grid-cols-2 gap-1.5 rounded-2xl bg-[var(--surface-muted)] p-1"
            role="tablist"
            aria-label="Choose login type"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'parent'}
              onClick={() => selectTab('parent')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[13.5px] font-semibold transition-all cursor-pointer ${
                activeTab === 'parent'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shield className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
              Parent Login
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'child'}
              onClick={() => selectTab('child')}
              className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-[13.5px] font-semibold transition-all cursor-pointer ${
                activeTab === 'child'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Smartphone className="h-4 w-4 text-[var(--accent)]" strokeWidth={2} />
              Child Login
            </button>
          </div>

          <h1 className="mt-6 text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            {activeTab === 'parent' ? 'Parent Sign In' : 'Child / Device Login'}
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[var(--text-secondary)]">
            {activeTab === 'parent'
              ? 'Sign in to generate pairing codes & QR invitations and manage connected devices.'
              : 'Sign in on the child device to enter a pairing code, manage accessibility & permission options, and configure app settings.'}
          </p>

          {!supabase ? (
            <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-[13px] text-[var(--text-secondary)]">
              <strong className="font-medium text-[var(--text-primary)]">Preview mode active.</strong>{' '}
              Add Supabase keys in <code className="rounded bg-[var(--surface)] px-1 py-0.5 text-[12px]">.env.local</code>, or{' '}
              <Link
                href={activeTab === 'child' ? '/child' : '/devices?add=1'}
                className="font-medium text-[var(--accent)] hover:underline"
              >
                open {activeTab === 'child' ? 'Child View' : 'Devices'}
              </Link>
              .
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-[var(--text-primary)]">
                {activeTab === 'parent' ? 'Parent email' : 'Child account email'}
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="g-input"
                placeholder={activeTab === 'parent' ? 'parent@example.com' : 'child@example.com'}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-[13px] font-medium text-[var(--text-primary)]">
                  Password
                </label>
                <Link href="/forgot-password" className="text-[12.5px] font-medium text-[var(--accent)] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <input
                id="password"
                type="password"
                autoComplete="current-password"
                className="g-input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            <button type="submit" disabled={loading} className="g-btn-primary w-full py-2.5 text-[15px]">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>{activeTab === 'parent' ? 'Sign in as Parent' : 'Sign in as Child'}</span>
              {!loading ? <ArrowRight className="h-4 w-4" /> : null}
            </button>
          </form>

          <p className="mt-6 text-center text-[13.5px] text-[var(--text-secondary)]">
            {activeTab === 'parent' ? 'Need a parent account?' : 'First time on this phone?'}{' '}
            <Link
              href={`/register?role=${activeTab}`}
              className="font-medium text-[var(--accent)] hover:underline"
            >
              Create {activeTab === 'parent' ? 'Parent' : 'Child'} account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
