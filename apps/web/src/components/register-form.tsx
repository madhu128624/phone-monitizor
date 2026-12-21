'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, Shield, Smartphone } from 'lucide-react';
import { registerSchema, type UserRole } from '@guardian/shared';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

export function RegisterForm({ initialRole }: { initialRole: UserRole }) {
  const router = useRouter();
  const [role, setRole] = useState<UserRole>(initialRole);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

  function selectRole(next: UserRole) {
    setRole(next);
    setError(null);
    if (typeof window !== 'undefined') {
      const nextUrl = new URL(window.location.href);
      nextUrl.searchParams.set('role', next);
      window.history.replaceState(null, '', `${nextUrl.pathname}${nextUrl.search}`);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsed = registerSchema.safeParse({
      fullName,
      email,
      password,
      confirmPassword,
      role,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please review the form fields.');
      return;
    }

    if (!supabase) {
      setError(
        'Supabase is not configured yet. Add your project keys in apps/web/.env.local to register live accounts.'
      );
      return;
    }

    try {
      setLoading(true);
      const { data, error: signUpErr } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            full_name: parsed.data.fullName,
            role: parsed.data.role,
          },
          emailRedirectTo: `${window.location.origin}/auth/confirm`,
        },
      });
      if (signUpErr) {
        setError(signUpErr.message);
        return;
      }

      if (data.session) {
        router.replace(parsed.data.role === 'child' ? '/child' : '/devices?add=1');
        router.refresh();
      } else {
        setSuccess(
          'Account created! Check your email inbox to confirm your address before signing in.'
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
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
        <div className="g-card w-full max-w-[460px] p-7 sm:p-8 animate-fade-up">
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Create your account
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[var(--text-secondary)]">
            Choose whether this account manages devices or belongs to a paired device owner.
          </p>

          {/* Role Selection */}
          <div className="mt-5 grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account role">
            <button
              type="button"
              role="radio"
              aria-checked={role === 'parent'}
              onClick={() => selectRole('parent')}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                role === 'parent'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <Shield
                className={`h-5 w-5 ${role === 'parent' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
                strokeWidth={1.9}
              />
              <div className="mt-2.5 text-[14.5px] font-semibold text-[var(--text-primary)]">
                Parent
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                Invite &amp; assist paired devices
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={role === 'child'}
              onClick={() => selectRole('child')}
              className={`rounded-2xl border p-4 text-left transition-all cursor-pointer ${
                role === 'child'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--border-strong)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
              }`}
            >
              <Smartphone
                className={`h-5 w-5 ${role === 'child' ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
                strokeWidth={1.9}
              />
              <div className="mt-2.5 text-[14.5px] font-semibold text-[var(--text-primary)]">
                Child / Owner
              </div>
              <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                Enter pairing code &amp; control access
              </div>
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
            <div>
              <label htmlFor="fullName" className="mb-1.5 block text-[13px] font-medium">
                Full name
              </label>
              <input
                id="fullName"
                type="text"
                autoComplete="name"
                className="g-input"
                placeholder="Alex Morgan"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium">
                Email
              </label>
              <input
                id="email"
                type="email"
                autoComplete="email"
                className="g-input"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium">
                Password
              </label>
              <input
                id="password"
                type="password"
                autoComplete="new-password"
                className="g-input"
                placeholder="Min 8 chars, 1 uppercase, 1 number"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <div>
              <label htmlFor="confirmPassword" className="mb-1.5 block text-[13px] font-medium">
                Confirm password
              </label>
              <input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                className="g-input"
                placeholder="Repeat password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
              />
            </div>

            {error ? (
              <div className="flex items-start gap-2 rounded-xl bg-[var(--danger-soft)] px-3.5 py-2.5 text-[13px] text-[var(--danger)]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {success ? (
              <div className="flex items-start gap-2 rounded-xl bg-[var(--success-soft)] px-3.5 py-2.5 text-[13px] text-[var(--success)]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{success}</span>
              </div>
            ) : null}

            <button type="submit" disabled={loading} className="g-btn-primary mt-2 w-full py-2.5 text-[15px]">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              <span>Create {role === 'parent' ? 'Parent' : 'Child / Device'} Account</span>
            </button>
          </form>

          <p className="mt-5 text-center text-[13.5px] text-[var(--text-secondary)]">
            Already have an account?{' '}
            <Link href={`/login?role=${role}`} className="font-medium text-[var(--accent)] hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
