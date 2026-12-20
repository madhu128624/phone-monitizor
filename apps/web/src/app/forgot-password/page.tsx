'use client';

import { useState } from 'react';
import Link from 'next/link';
import { AlertCircle, ArrowLeft, CheckCircle2, Loader2 } from 'lucide-react';
import { forgotPasswordSchema } from '@guardian/shared';
import { createClient } from '@/lib/supabase/client';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter a valid email.');
      return;
    }

    if (!supabase) {
      setError('Supabase is not configured yet. Connect .env.local to send password reset emails.');
      return;
    }

    try {
      setLoading(true);
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
        redirectTo: `${window.location.origin}/auth/confirm?next=/settings`,
      });
      if (resetErr) {
        setError(resetErr.message);
        return;
      }
      setSent(true);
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
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--accent)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to sign in
          </Link>
          <h1 className="mt-4 text-[25px] font-semibold tracking-[-0.025em]">Reset password</h1>
          <p className="mt-1.5 text-[14.5px] text-[var(--text-secondary)]">
            Enter the email linked to your account and we will send a secure reset link.
          </p>

          {sent ? (
            <div className="mt-6 flex items-start gap-2.5 rounded-xl bg-[var(--success-soft)] p-4 text-[13.5px] text-[var(--success)]">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>If an account exists for {email}, a reset link has been sent.</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium">
                  Email address
                </label>
                <input
                  id="email"
                  type="email"
                  className="g-input"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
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
                <span>Send reset link</span>
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
