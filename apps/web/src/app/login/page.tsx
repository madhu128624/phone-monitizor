'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, Loader2 } from 'lucide-react';
import { loginSchema } from '@guardian/shared';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const supabase = createClient();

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
        'Supabase is not configured yet. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local, or open the preview dashboard below.'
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

      // Fetch role from profiles table (never trust editable JWT user_metadata)
      const { data: prof } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', data.user.id)
        .maybeSingle();

      router.push(prof?.role === 'child' ? '/child' : '/overview');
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
        <div className="g-card w-full max-w-[420px] p-7 sm:p-8 animate-fade-up">
          <h1 className="text-[26px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Welcome back
          </h1>
          <p className="mt-1.5 text-[14.5px] text-[var(--text-secondary)]">
            Sign in to manage connected devices or approve family assistance requests.
          </p>

          {!supabase ? (
            <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface-muted)] p-3.5 text-[13px] text-[var(--text-secondary)]">
              <strong className="font-medium text-[var(--text-primary)]">Preview mode active.</strong>{' '}
              Add your Supabase credentials in <code className="rounded bg-[var(--surface)] px-1 py-0.5 text-[12px]">.env.local</code> to enable live authentication, or{' '}
              <Link href="/overview" className="font-medium text-[var(--accent)] hover:underline">
                continue to the dashboard preview
              </Link>
              .
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-[var(--text-primary)]">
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
              <span>Sign in</span>
              {!loading ? <ArrowRight className="h-4 w-4" /> : null}
            </button>
          </form>

          <p className="mt-6 text-center text-[13.5px] text-[var(--text-secondary)]">
            New to Phone Monitizor?{' '}
            <Link href="/register" className="font-medium text-[var(--accent)] hover:underline">
              Create an account
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
