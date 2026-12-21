'use client';

import { Bell, CheckCircle2, Palette, ShieldCheck } from 'lucide-react';
import { PRIVACY_COMMITMENTS } from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { useTheme, type ThemeMode } from '@/components/theme-provider';
import { SectionHeader, StatusBadge, ToggleSwitch } from '@/components/ui';

const PREF_ROWS = [
  { key: 'pairing_requests', label: 'Pairing Requests', desc: 'Alert when a device attempts to join.' },
  { key: 'pairing_approvals', label: 'Pairing Approvals', desc: 'Alert once a child approves pairing.' },
  { key: 'camera_requests', label: 'Camera Session Requests', desc: 'Alert on every camera request.' },
  { key: 'session_ended', label: 'Session Ended Alerts', desc: 'Notify when either party stops sharing.' },
  { key: 'permission_revoked', label: 'Permission Revocations', desc: 'Notify immediately when consent is withdrawn.' },
  { key: 'push_enabled', label: 'Mobile Push Notifications', desc: 'Deliver alerts via Expo Push Notifications.' },
] as const;

export default function SettingsPage() {
  const { mode: themeMode, setMode } = useTheme();
  const { mode: dataMode, notificationPrefs, updateNotificationPrefs } = useAppData();

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Settings"
        description="Appearance, notifications, privacy guarantees, and backend connection status."
      />

      {/* Appearance */}
      <section className="g-card p-6">
        <div className="flex items-center gap-2.5">
          <Palette className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="text-[17px] font-semibold">Appearance</h2>
        </div>
        <p className="mt-1 text-[13.5px] text-[var(--text-secondary)]">
          Match your system preference or pick Light / Dark mode explicitly.
        </p>
        <div className="mt-4 inline-flex rounded-full bg-[var(--surface-muted)] p-1">
          {(['light', 'dark', 'system'] as ThemeMode[]).map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => setMode(opt)}
              className={`rounded-full px-5 py-1.5 text-[13.5px] font-medium capitalize transition-all cursor-pointer ${
                themeMode === opt
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {opt}
            </button>
          ))}
        </div>
      </section>

      {/* Notifications */}
      <section className="g-card overflow-hidden">
        <div className="flex items-center gap-2.5 border-b border-[var(--border)] px-6 py-4">
          <Bell className="h-5 w-5 text-[var(--accent)]" />
          <h2 className="text-[17px] font-semibold">Notifications</h2>
        </div>
        <div className="divide-y divide-[var(--border)]">
          {PREF_ROWS.map(({ key, label, desc }) => (
            <div key={key} className="flex items-center justify-between gap-4 px-6 py-4">
              <div>
                <div className="text-[14.5px] font-medium">{label}</div>
                <div className="text-[12.5px] text-[var(--text-secondary)]">{desc}</div>
              </div>
              <ToggleSwitch
                checked={notificationPrefs[key]}
                onChange={(next) => void updateNotificationPrefs({ [key]: next })}
                label={label}
              />
            </div>
          ))}
        </div>
      </section>

      {/* Backend Connection Status */}
      <section className="g-card p-6 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[17px] font-semibold">Backend Connection</h2>
          <StatusBadge tone={dataMode === 'supabase' ? 'success' : 'warning'}>
            {dataMode === 'supabase' ? 'Supabase Connected' : 'Local Preview Mode'}
          </StatusBadge>
        </div>
        <p className="text-[13.5px] text-[var(--text-secondary)]">
          {dataMode === 'supabase'
            ? 'Authentication, Row Level Security, Realtime signaling, and location history are synced with Supabase.'
            : 'Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/web/.env.local to connect your live Supabase PostgreSQL project.'}
        </p>
        <div className="rounded-xl bg-[var(--surface-muted)] p-3.5 text-[12.5px] text-[var(--text-secondary)] space-y-1">
          <div>
            Map provider: <strong className="text-[var(--text-primary)]">Leaflet + OpenStreetMap</strong> (no API key required).
          </div>
          <div>
            Camera transport: <strong className="text-[var(--text-primary)]">WebRTC over Supabase Realtime</strong> with STUN + server-configured TURN (<code className="text-[12px]">/api/webrtc/ice</code>).
          </div>
        </div>
      </section>

      {/* Privacy Commitments */}
      <section className="g-card p-6 space-y-3">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="h-5 w-5 text-[var(--success)]" />
          <h2 className="text-[17px] font-semibold">Privacy Architecture</h2>
        </div>
        <ul className="space-y-2.5 text-[13.5px] text-[var(--text-secondary)]">
          {PRIVACY_COMMITMENTS.map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
