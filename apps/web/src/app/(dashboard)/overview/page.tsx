'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Activity,
  BatteryCharging,
  BatteryMedium,
  Camera,
  ChevronRight,
  Clock,
  MapPin,
  MonitorUp,
  Plus,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { formatRelativeTime, getTimeGreeting } from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { EmptyState, PlatformIcon, StatusBadge } from '@/components/ui';

export default function OverviewPage() {
  const { profile, devices, sessionRequests, sessions, activityLogs, stopSession } = useAppData();

  const greeting = useSyncExternalStore(
    () => () => {},
    () => getTimeGreeting(),
    () => 'Welcome back'
  );
  const firstName = profile?.full_name?.split(' ')[0];
  const onlineCount = devices.filter((d) => d.is_online).length;
  const activeSessions = sessions.filter((s) => s.status === 'active' || s.status === 'approved');
  const pendingRequests = sessionRequests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-8">
      {/* Welcome header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[32px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            {greeting}
            {firstName ? `, ${firstName}` : ''}
          </h1>
          <p className="mt-1 text-[15.5px] text-[var(--text-secondary)]">
            Your connected devices at a glance.
          </p>
        </div>
        <Link href="/devices?add=1" className="g-btn-primary">
          <Plus className="h-4 w-4" strokeWidth={2.2} />
          Add Device
        </Link>
      </div>

      {/* Summary strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="g-card p-5">
          <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">Connected Devices</div>
          <div className="mt-2 text-[28px] font-semibold tracking-[-0.025em]">{devices.length}</div>
          <div className="mt-1 text-[12px] text-[var(--success)]">{onlineCount} online now</div>
        </div>
        <div className="g-card p-5">
          <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">Active Sessions</div>
          <div className="mt-2 text-[28px] font-semibold tracking-[-0.025em]">{activeSessions.length}</div>
          <div className="mt-1 text-[12px] text-[var(--text-secondary)]">Visible on device</div>
        </div>
        <div className="g-card p-5">
          <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">Pending Approvals</div>
          <div className="mt-2 text-[28px] font-semibold tracking-[-0.025em]">{pendingRequests.length}</div>
          <div className="mt-1 text-[12px] text-[var(--text-secondary)]">Awaiting owner consent</div>
        </div>
        <div className="g-card p-5">
          <div className="text-[12.5px] font-medium text-[var(--text-secondary)]">Location Sharing</div>
          <div className="mt-2 text-[28px] font-semibold tracking-[-0.025em]">
            {devices.filter((d) => d.location_sharing_mode !== 'off').length}
          </div>
          <div className="mt-1 text-[12px] text-[var(--text-secondary)]">Authorized now</div>
        </div>
      </div>

      {/* Active Sessions banner if any */}
      {activeSessions.length > 0 ? (
        <section className="g-card border-[var(--danger)]/30 bg-[var(--danger-soft)] p-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="h-2.5 w-2.5 rounded-full bg-[var(--danger)] animate-live-dot" />
              <div>
                <h2 className="text-[15px] font-semibold text-[var(--text-primary)]">
                  {activeSessions.length} active assistance session{activeSessions.length > 1 ? 's' : ''}
                </h2>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  The device owner sees an unmistakable indicator and can stop sharing anytime.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {activeSessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => void stopSession(s.id, 'Ended from dashboard overview')}
                  className="g-btn-danger py-1.5 px-3.5 text-[13px]"
                >
                  End {s.session_type.replace('_', ' ')}
                </button>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Device Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Connected Devices</h2>
          <Link href="/devices" className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--accent)] hover:underline">
            Manage all
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        {devices.length === 0 ? (
          <EmptyState
            icon={<Smartphone className="h-6 w-6" />}
            title="No connected devices yet"
            description="Generate a single-use pairing code or QR code to invite a child's phone or laptop with explicit consent."
            action={
              <Link href="/devices?add=1" className="g-btn-primary">
                <Plus className="h-4 w-4" />
                Add first device
              </Link>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {devices.map((device) => {
              const cameraOk = device.permissions.some((p) => p.feature === 'camera' && p.is_granted);
              const screenOk = device.permissions.some((p) => p.feature === 'screen_share' && p.is_granted);
              const locActive = device.location_sharing_mode !== 'off';

              return (
                <article key={device.id} className="g-card flex flex-col justify-between p-6">
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3.5">
                        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)] text-[var(--text-primary)]">
                          <PlatformIcon platform={device.platform} className="h-6 w-6" />
                        </div>
                        <div>
                          <h3 className="text-[17px] font-semibold tracking-[-0.015em]">
                            {device.name}
                          </h3>
                          <p className="text-[13px] text-[var(--text-secondary)]">
                            {device.os_version ?? device.platform}
                          </p>
                        </div>
                      </div>
                      <StatusBadge tone={device.is_online ? 'success' : 'neutral'} dot>
                        {device.is_online ? 'Online' : 'Offline'}
                      </StatusBadge>
                    </div>

                    <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-[var(--surface-muted)] p-3 text-[12.5px]">
                      <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{formatRelativeTime(device.last_active_at)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        {device.is_charging ? (
                          <BatteryCharging className="h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                        ) : (
                          <BatteryMedium className="h-3.5 w-3.5 shrink-0" />
                        )}
                        <span>{device.battery_level != null ? `${device.battery_level}%` : '—'}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                        <MapPin className={`h-3.5 w-3.5 shrink-0 ${locActive ? 'text-[var(--accent)]' : ''}`} />
                        <span className="truncate">{locActive ? 'Sharing' : 'Loc. off'}</span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-1.5">
                      <StatusBadge tone={locActive ? 'accent' : 'neutral'}>
                        Location {locActive ? device.location_sharing_mode.replace('_', ' ') : 'off'}
                      </StatusBadge>
                      <StatusBadge tone={cameraOk ? 'success' : 'neutral'}>
                        Camera {cameraOk ? 'consent-ready' : 'disabled'}
                      </StatusBadge>
                      <StatusBadge tone={screenOk ? 'success' : 'neutral'}>
                        Screen {screenOk ? 'consent-ready' : 'disabled'}
                      </StatusBadge>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-3 gap-2 border-t border-[var(--border)] pt-4">
                    <Link
                      href={`/location?device=${device.id}`}
                      className="g-btn-secondary py-2 px-2 text-[12.5px]"
                    >
                      <MapPin className="h-3.5 w-3.5" />
                      Location
                    </Link>
                    <Link
                      href={`/camera?device=${device.id}`}
                      className="g-btn-secondary py-2 px-2 text-[12.5px]"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Camera
                    </Link>
                    <Link
                      href={`/screen-sharing?device=${device.id}`}
                      className="g-btn-secondary py-2 px-2 text-[12.5px]"
                    >
                      <MonitorUp className="h-3.5 w-3.5" />
                      Screen
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Recent Activity */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-semibold tracking-[-0.02em]">Recent Activity</h2>
          <Link href="/activity" className="inline-flex items-center gap-1 text-[13.5px] font-medium text-[var(--accent)] hover:underline">
            View full log
            <ChevronRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="g-card divide-y divide-[var(--border)] overflow-hidden">
          {activityLogs.slice(0, 5).map((log) => (
            <div key={log.id} className="flex items-center justify-between gap-4 px-5 py-4">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text-secondary)]">
                  {log.authorization_status === 'authorized' ? (
                    <ShieldCheck className="h-4 w-4 text-[var(--success)]" />
                  ) : (
                    <Activity className="h-4 w-4" />
                  )}
                </span>
                <div>
                  <p className="text-[14px] font-medium text-[var(--text-primary)]">{log.summary}</p>
                  <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">
                    {log.device_name ? `${log.device_name} · ` : ''}
                    {formatRelativeTime(log.created_at)}
                  </p>
                </div>
              </div>
              <StatusBadge
                tone={
                  log.authorization_status === 'authorized'
                    ? 'success'
                    : log.authorization_status === 'revoked' || log.authorization_status === 'declined'
                    ? 'danger'
                    : log.authorization_status === 'pending'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {log.authorization_status}
              </StatusBadge>
            </div>
          ))}
          {activityLogs.length === 0 ? (
            <div className="px-5 py-8 text-center text-[14px] text-[var(--text-secondary)]">
              No activity recorded yet.
            </div>
          ) : null}
        </div>
      </section>
    </div>
  );
}
