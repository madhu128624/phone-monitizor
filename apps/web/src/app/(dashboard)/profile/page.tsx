'use client';

import { useState } from 'react';
import { CheckCircle2, LogOut } from 'lucide-react';
import { useAppData } from '@/components/app-data-provider';
import { SectionHeader, StatusBadge } from '@/components/ui';

export default function ProfilePage() {
  const { profile, updateProfile, mode } = useAppData();
  const [draftName, setDraftName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const fullName = draftName ?? profile?.full_name ?? '';

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!fullName.trim()) return;
    await updateProfile({
      full_name: fullName.trim(),
      theme_preference: profile?.theme_preference ?? 'system',
    });
    setDraftName(null);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div className="space-y-8">
      <SectionHeader title="Profile" description="Manage your account details and active session." />

      <div className="g-card max-w-xl p-6 sm:p-7 space-y-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--accent-soft)] text-[22px] font-semibold text-[var(--accent)]">
            {(profile?.full_name?.[0] ?? 'A').toUpperCase()}
          </div>
          <div>
            <div className="text-[18px] font-semibold">{profile?.full_name ?? 'Account'}</div>
            <div className="mt-0.5 flex items-center gap-2 text-[13.5px] text-[var(--text-secondary)]">
              <span>{profile?.email ?? 'preview@example.com'}</span>
              <StatusBadge tone="accent">{profile?.role ?? 'parent'}</StatusBadge>
            </div>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-4 border-t border-[var(--border)] pt-5">
          <div>
            <label htmlFor="name" className="mb-1.5 block text-[13px] font-medium">
              Full name
            </label>
            <input
              id="name"
              type="text"
              className="g-input"
              value={fullName}
              onChange={(e) => setDraftName(e.target.value)}
              required
            />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium">Email</label>
            <input type="text" className="g-input opacity-70" value={profile?.email ?? ''} disabled />
          </div>

          <div>
            <label className="mb-1.5 block text-[13px] font-medium">Account role</label>
            <input
              type="text"
              className="g-input opacity-70 capitalize"
              value={profile?.role === 'child' ? 'Child / Device Owner' : 'Parent'}
              disabled
            />
            <p className="mt-1 text-[12px] text-[var(--text-secondary)]">
              Roles are locked after registration to prevent unauthorized privilege changes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button type="submit" className="g-btn-primary">
              Save changes
            </button>
            {saved ? (
              <span className="inline-flex items-center gap-1.5 text-[13px] text-[var(--success)]">
                <CheckCircle2 className="h-4 w-4" />
                Saved
              </span>
            ) : null}
          </div>
        </form>

        {mode === 'supabase' ? (
          <form action="/auth/signout" method="post" className="border-t border-[var(--border)] pt-5">
            <button type="submit" className="g-btn-secondary text-[var(--danger)]">
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </form>
        ) : null}
      </div>
    </div>
  );
}
