'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, RotateCw } from 'lucide-react';
import { BrandMark } from '@/components/brand-mark';

export default function GlobalRouteError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('Phone Monitizor client error:', error);
  }, [error]);

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="flex h-16 items-center px-5 sm:px-8">
        <Link href="/">
          <BrandMark />
        </Link>
      </header>
      <main className="flex flex-1 items-center justify-center px-5 pb-16">
        <div className="g-card w-full max-w-md p-7 space-y-4">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--danger-soft)] text-[var(--danger)]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">
            Something interrupted this screen
          </h1>
          <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
            If you just updated the app or switched accounts, a quick reload clears stale browser state.
          </p>
          <p className="rounded-xl bg-[var(--surface-muted)] px-3 py-2 font-mono text-[12px] text-[var(--text-secondary)] break-words">
            {error?.message || 'Unexpected client error'}
          </p>
          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => {
                if (typeof window !== 'undefined') {
                  window.location.reload();
                } else {
                  reset();
                }
              }}
              className="g-btn-primary"
            >
              <RotateCw className="h-4 w-4" />
              Reload page
            </button>
            <Link href="/login" className="g-btn-secondary">
              Go to sign in
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}
