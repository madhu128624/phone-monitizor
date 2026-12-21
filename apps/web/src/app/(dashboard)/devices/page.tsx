'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  QrCode,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  PAIRING_CODE_TTL_MINUTES,
  PAIRING_EXPIRY_OPTIONS,
  PERMISSION_META,
  formatPairingCode,
  formatRelativeTime,
  type DevicePairing,
  type PermissionFeature,
} from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { EmptyState, PlatformIcon, SectionHeader, StatusBadge } from '@/components/ui';

const ALL_FEATURES: PermissionFeature[] = ['location', 'camera', 'notifications'];

export default function DevicesPage() {
  const { devices, pairings, createPairing, revokePairing, disconnectDevice } = useAppData();

  const urlWantsAdd = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('add') === '1',
    () => false
  );
  const [showAddOverride, setShowAddOverride] = useState<boolean | null>(null);
  const showAdd = showAddOverride ?? urlWantsAdd;
  const setShowAdd = (next: boolean) => setShowAddOverride(next);
  const [selectedScopes, setSelectedScopes] = useState<PermissionFeature[]>([
    'location',
    'camera',
    'notifications',
  ]);
  const [expiryMinutes, setExpiryMinutes] = useState<number>(PAIRING_CODE_TTL_MINUTES);
  const selectedExpiry =
    PAIRING_EXPIRY_OPTIONS.find((opt) => opt.minutes === expiryMinutes) ??
    PAIRING_EXPIRY_OPTIONS[4];
  const [activePairing, setActivePairing] = useState<DevicePairing | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmDisconnectId, setConfirmDisconnectId] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function buildQr() {
      if (!activePairing) {
        setQrDataUrl(null);
        return;
      }
      const payload = JSON.stringify({
        app: 'phone-monitizor',
        code: activePairing.pairing_code,
        expires_at: activePairing.expires_at,
      });
      const url = await QRCode.toDataURL(payload, {
        width: 220,
        margin: 1,
        color: { dark: '#1D1D1F', light: '#FFFFFF' },
      });
      if (!cancelled) setQrDataUrl(url);
    }
    void buildQr();
    return () => {
      cancelled = true;
    };
  }, [activePairing]);

  function toggleScope(feature: PermissionFeature) {
    setSelectedScopes((prev) =>
      prev.includes(feature) ? prev.filter((f) => f !== feature) : [...prev, feature]
    );
  }

  async function handleGenerate() {
    setLocalError(null);
    if (selectedScopes.length === 0) {
      setLocalError('Select at least one permission to request during pairing.');
      return;
    }
    try {
      setBusy(true);
      const created = await createPairing(selectedScopes, expiryMinutes);
      setActivePairing(created);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string'
          ? err.message
          : 'Unable to generate pairing code.';
      setLocalError(msg);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopy(code: string) {
    try {
      await navigator.clipboard?.writeText(formatPairingCode(code));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setLocalError('Copy blocked by browser permissions. Copy the code manually.');
    }
  }

  async function handleDisconnect(deviceId: string) {
    await disconnectDevice(deviceId);
    setConfirmDisconnectId(null);
  }

  const pendingPairings = pairings.filter((p) => p.status === 'pending');

  return (
    <div className="space-y-8">
      <SectionHeader
        title="My Devices"
        description="Pair Android, iOS, Windows, or macOS devices with expiring single-use invitations."
        action={
          <button
            type="button"
            onClick={() => {
              setActivePairing(null);
              setLocalError(null);
              setShowAdd(true);
            }}
            className="g-btn-primary"
          >
            <Plus className="h-4 w-4" strokeWidth={2.2} />
            Add Device
          </button>
        }
      />

      {/* Active Pairing Drawer/Card */}
      {showAdd ? (
        <section className="g-card p-6 sm:p-7 animate-fade-up">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 className="text-[20px] font-semibold tracking-[-0.02em]">
                {activePairing ? 'Scan or enter pairing code' : 'Invite a new device'}
              </h2>
              <p className="mt-1 text-[14px] text-[var(--text-secondary)]">
                {activePairing
                  ? 'The device owner will see your identity and requested permissions before approving.'
                  : 'Choose which permissions to request. The device owner approves or declines each scope individually.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              aria-label="Close pairing dialog"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {!activePairing ? (
            <div className="mt-5 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                {ALL_FEATURES.map((feat) => {
                  const meta = PERMISSION_META[feat];
                  const checked = selectedScopes.includes(feat);
                  return (
                    <label
                      key={feat}
                      className={`flex items-start gap-3 rounded-2xl border p-4 cursor-pointer transition-colors ${
                        checked
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                          : 'border-[var(--border)] bg-[var(--surface)]'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleScope(feat)}
                        className="mt-1 h-4 w-4 accent-[#007AFF]"
                      />
                      <div>
                        <div className="text-[14.5px] font-semibold">{meta.label}</div>
                        <div className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                          {meta.description}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>

              {localError ? (
                <p className="text-[13px] text-[var(--danger)]">{localError}</p>
              ) : null}

              <div className="flex flex-wrap items-end gap-4 pt-1">
                <div className="min-w-[210px]">
                  <label
                    htmlFor="pairing-expiry"
                    className="mb-1.5 block text-[12.5px] font-medium text-[var(--text-secondary)]"
                  >
                    Invitation code validity
                  </label>
                  <select
                    id="pairing-expiry"
                    value={expiryMinutes}
                    onChange={(e) => setExpiryMinutes(Number(e.target.value))}
                    className="g-input py-2 text-[13.5px]"
                  >
                    {PAIRING_EXPIRY_OPTIONS.map((opt) => (
                      <option key={opt.minutes} value={opt.minutes}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button type="button" onClick={handleGenerate} disabled={busy} className="g-btn-primary">
                  <KeyRound className="h-4 w-4" />
                  {busy ? 'Generating…' : `Generate ${selectedExpiry.shortLabel} code & QR`}
                </button>
              </div>
              <p className="text-[12.5px] text-[var(--text-secondary)]">
                Single-use invitation code. Once paired, the device stays connected indefinitely (for months or years) until disconnected.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 md:grid-cols-[240px_1fr] md:items-center">
              <div className="flex flex-col items-center rounded-2xl border border-[var(--border)] bg-white p-4">
                {qrDataUrl ? (
                  <Image
                    src={qrDataUrl}
                    alt="Device pairing QR code"
                    width={200}
                    height={200}
                    unoptimized
                    className="rounded-lg"
                  />
                ) : (
                  <div className="flex h-[200px] w-[200px] items-center justify-center text-[#86868B]">
                    <QrCode className="h-12 w-12" />
                  </div>
                )}
              </div>

              <div className="space-y-4">
                <div>
                  <div className="text-[12px] font-medium uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    Pairing Code
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-3">
                    <span className="font-mono text-[32px] font-semibold tracking-[0.08em] text-[var(--text-primary)]">
                      {formatPairingCode(activePairing.pairing_code)}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopy(activePairing.pairing_code)}
                      className="g-btn-secondary py-1.5 px-3 text-[13px]"
                    >
                      {copied ? <Check className="h-3.5 w-3.5 text-[var(--success)]" /> : <Copy className="h-3.5 w-3.5" />}
                      {copied ? 'Copied' : 'Copy'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {activePairing.requested_permissions.map((f) => {
                    const meta = PERMISSION_META[f];
                    if (!meta) return null;
                    return (
                      <StatusBadge key={f} tone="accent">
                        {meta.shortLabel}
                      </StatusBadge>
                    );
                  })}
                </div>

                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  Open Phone Monitizor on the child&apos;s device (or test right now inside{' '}
                  <Link href="/child" className="font-medium text-[var(--accent)] hover:underline">
                    Child Device View
                  </Link>
                  ) and enter this code. Code expires{' '}
                  <strong className="text-[var(--text-primary)]">
                    {new Date(activePairing.expires_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </strong>
                  . Once approved, the connection itself stays active until disconnected.
                </p>
              </div>
            </div>
          )}
        </section>
      ) : null}

      {/* Connected Devices */}
      {devices.length === 0 ? (
        <EmptyState
          icon={<Smartphone className="h-6 w-6" />}
          title="No paired devices"
          description="Click Add Device to create a single-use pairing code and QR invitation."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {devices.map((device) => (
            <div key={device.id} className="g-card p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[var(--surface-muted)]">
                    <PlatformIcon platform={device.platform} className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="text-[17px] font-semibold">{device.name}</h3>
                    <p className="text-[13px] text-[var(--text-secondary)]">
                      {device.os_version ?? device.platform} · Last active{' '}
                      {formatRelativeTime(device.last_active_at)}
                    </p>
                  </div>
                </div>
                <StatusBadge tone={device.is_online ? 'success' : 'neutral'} dot>
                  {device.is_online ? 'Online' : 'Offline'}
                </StatusBadge>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {device.permissions.map((perm) => {
                  const meta = PERMISSION_META[perm.feature];
                  if (!meta) return null;
                  return (
                    <StatusBadge key={perm.id} tone={perm.is_granted ? 'success' : 'neutral'}>
                      {meta.shortLabel}: {perm.is_granted ? 'Allowed' : 'Off'}
                    </StatusBadge>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                <Link
                  href={`/permissions?device=${device.id}`}
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--accent)] hover:underline"
                >
                  <ShieldCheck className="h-4 w-4" />
                  Permissions
                </Link>

                {confirmDisconnectId === device.id ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDisconnect(device.id)}
                      className="g-btn-danger py-1.5 px-3 text-[12.5px]"
                    >
                      Confirm Disconnect
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDisconnectId(null)}
                      className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDisconnectId(device.id)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--danger)] hover:underline cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Disconnect
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pending Invitations */}
      {pendingPairings.length > 0 ? (
        <section className="space-y-3">
          <h2 className="text-[18px] font-semibold">Pending Invitations</h2>
          <div className="g-card divide-y divide-[var(--border)]">
            {pendingPairings.map((p) => (
              <div key={p.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                <div>
                  <div className="font-mono text-[16px] font-semibold tracking-[0.06em]">
                    {formatPairingCode(p.pairing_code)}
                  </div>
                  <div className="text-[12.5px] text-[var(--text-secondary)]">
                    Expires{' '}
                    {new Date(p.expires_at).toLocaleString([], {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {' · '}
                    {p.requested_permissions
                      .map((f) => PERMISSION_META[f]?.shortLabel)
                      .filter(Boolean)
                      .join(', ')}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void revokePairing(p.id)}
                  className="g-btn-secondary py-1.5 px-3 text-[12.5px] text-[var(--danger)]"
                >
                  Revoke code
                </button>
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
