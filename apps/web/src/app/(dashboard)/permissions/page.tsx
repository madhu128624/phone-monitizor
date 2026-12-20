'use client';

import { useState, useSyncExternalStore } from 'react';
import { Lock, ShieldCheck } from 'lucide-react';
import { PERMISSION_META, type PermissionFeature } from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { EmptyState, PlatformIcon, SectionHeader, StatusBadge, ToggleSwitch } from '@/components/ui';

export default function PermissionsPage() {
  const { devices, updatePermission, mode, profile } = useAppData();
  const queryDeviceId = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('device') ?? '',
    () => ''
  );
  const [pickedId, setPickedId] = useState<string>('');
  const selectedId = pickedId || queryDeviceId || devices[0]?.id || '';
  const setSelectedId = (id: string) => setPickedId(id);

  const device = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;

  // In live Supabase mode, RLS strictly limits permission mutations to the device owner.
  const canEdit = mode === 'preview' || (device && profile?.id === device.owner_id);

  async function toggle(feature: PermissionFeature, next: boolean) {
    if (!device) return;
    await updatePermission(
      device.id,
      feature,
      next,
      next ? (feature === 'location' || feature === 'notifications' ? 'ongoing' : 'session_only') : 'disabled'
    );
  }

  return (
    <div className="space-y-8">
      <SectionHeader
        title="Permissions"
        description="Transparent per-device controls. Revoking a permission ends active sessions immediately."
      />

      {!device ? (
        <EmptyState
          icon={<Lock className="h-6 w-6" />}
          title="No connected devices"
          description="Pair a device to inspect and manage its permissions."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
          {/* Device Selector */}
          <div className="space-y-2">
            {devices.map((d) => (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedId(d.id)}
                className={`flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                  d.id === device.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-muted)]'
                }`}
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-muted)]">
                  <PlatformIcon platform={d.platform} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-semibold">{d.name}</div>
                  <div className="text-[12px] text-[var(--text-secondary)]">
                    {d.os_version ?? d.platform}
                  </div>
                </div>
              </button>
            ))}
          </div>

          {/* iOS-style grouped permission list */}
          <div className="space-y-4">
            {!canEdit ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--accent-soft)] px-4 py-3 text-[13.5px] text-[var(--text-primary)]">
                <ShieldCheck className="mr-1.5 inline h-4 w-4 text-[var(--accent)]" />
                Read-only for parent accounts. Only the device owner can grant or revoke device permissions from their own phone or Child Device View.
              </div>
            ) : null}

            <div className="g-card divide-y divide-[var(--border)] overflow-hidden">
              {(['location', 'camera', 'screen_share', 'notifications'] as PermissionFeature[]).map(
                (feat) => {
                  const meta = PERMISSION_META[feat];
                  const perm = device.permissions.find((p) => p.feature === feat);
                  const isGranted = perm?.is_granted ?? false;

                  return (
                    <div key={feat} className="flex items-start justify-between gap-5 p-5 sm:p-6">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-[16px] font-semibold">{meta.label}</h3>
                          <StatusBadge tone={isGranted ? 'success' : 'neutral'}>
                            {isGranted
                              ? perm?.grant_mode === 'session_only'
                                ? 'Per-session approval'
                                : 'Allowed'
                              : 'Disabled'}
                          </StatusBadge>
                          {perm?.os_permission_status && perm.os_permission_status !== 'undetermined' ? (
                            <StatusBadge
                              tone={
                                perm.os_permission_status === 'granted'
                                  ? 'accent'
                                  : perm.os_permission_status === 'denied'
                                  ? 'danger'
                                  : 'neutral'
                              }
                            >
                              OS: {perm.os_permission_status}
                            </StatusBadge>
                          ) : null}
                        </div>
                        <p className="text-[13.5px] text-[var(--text-secondary)]">
                          {meta.description}
                        </p>
                        <p className="text-[12px] text-[var(--text-tertiary)]">
                          {meta.consentNote}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={isGranted}
                        onChange={(next) => void toggle(feat, next)}
                        label={`Toggle ${meta.label}`}
                        disabled={!canEdit}
                      />
                    </div>
                  );
                }
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
