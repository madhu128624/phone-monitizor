'use client';

import dynamic from 'next/dynamic';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { Clock, Crosshair, ExternalLink, LocateFixed, MapPin, ShieldOff, Square } from 'lucide-react';
import {
  LOCATION_DURATION_OPTIONS,
  formatRelativeTime,
  type LocationSharingMode,
} from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { EmptyState, PlatformIcon, SectionHeader, StatusBadge } from '@/components/ui';

const LocationMap = dynamic(() => import('@/components/location-map'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[380px] items-center justify-center rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)] text-[14px] text-[var(--text-secondary)] sm:h-[440px]">
      Loading OpenStreetMap view…
    </div>
  ),
});

export default function LocationPage() {
  const { devices, locationHistory, setLocationSharing, pushLocationUpdate, mode, profile } =
    useAppData();

  const queryDeviceId = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('device') ?? '',
    () => ''
  );
  const [pickedId, setPickedId] = useState<string>('');
  const [selectedDuration, setSelectedDuration] = useState<string>('one_time');
  const [recenterToken, setRecenterToken] = useState(0);
  const [geoStatus, setGeoStatus] = useState<string | null>(null);
  const [geoBusy, setGeoBusy] = useState(false);

  const selectedId = pickedId || queryDeviceId || devices[0]?.id || '';
  const setSelectedId = (id: string) => setPickedId(id);

  const device = devices.find((d) => d.id === selectedId) ?? devices[0] ?? null;

  const deviceHistory = useMemo(
    () => (device ? locationHistory.filter((l) => l.device_id === device.id) : []),
    [device, locationHistory]
  );

  const isSharing = device ? device.location_sharing_mode !== 'off' : false;
  const currentLocation = isSharing ? deviceHistory[0] ?? null : null;
  const canShareFromThisBrowser = mode === 'preview' || (device && profile?.id === device.owner_id);

  async function handleShareBrowserLocation() {
    if (!device) return;
    setGeoStatus(null);

    if (!('geolocation' in navigator)) {
      setGeoStatus('Geolocation is not supported in this browser.');
      return;
    }

    const opt = LOCATION_DURATION_OPTIONS.find((o) =>
      o.value === 'time_limited'
        ? `${o.value}:${o.minutes}` === selectedDuration
        : o.value === selectedDuration
    );
    const sharingMode: Exclude<LocationSharingMode, 'off'> =
      opt?.value ?? 'one_time';

    setGeoBusy(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          await setLocationSharing(device.id, sharingMode, opt?.minutes ?? null);
          await pushLocationUpdate({
            deviceId: device.id,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
            sharingMode,
          });
          setGeoStatus('Authorized location shared once from this browser.');
        } catch (err) {
          setGeoStatus(err instanceof Error ? err.message : 'Unable to save location.');
        } finally {
          setGeoBusy(false);
        }
      },
      (err) => {
        setGeoBusy(false);
        setGeoStatus(`Location permission declined or unavailable: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Live Location"
        description="Interactive OpenStreetMap view showing only explicitly authorized coordinates."
      />

      {!device ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title="No connected devices"
          description="Pair a device to view authorized location sharing."
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          {/* Map + status banner */}
          <div className="space-y-4">
            <LocationMap
              current={currentLocation}
              history={isSharing ? deviceHistory : []}
              deviceName={device.name}
              recenterToken={recenterToken}
            />

            {currentLocation ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="inline-flex items-center gap-2 text-[13px] text-[var(--text-secondary)]">
                  <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)] animate-live-dot" />
                  Exact point pinned at{' '}
                  <code className="font-mono text-[var(--text-primary)]">
                    {currentLocation.latitude.toFixed(6)}, {currentLocation.longitude.toFixed(6)}
                  </code>
                </span>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setRecenterToken((n) => n + 1)}
                    className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                  >
                    <LocateFixed className="h-3.5 w-3.5" />
                    Center on pin
                  </button>
                  <a
                    href={`https://www.google.com/maps?q=${currentLocation.latitude},${currentLocation.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    Open in Google Maps
                  </a>
                </div>
              </div>
            ) : null}

            {!isSharing ? (
              <div className="g-card flex items-start gap-3 p-4 text-[13.5px] text-[var(--text-secondary)]">
                <ShieldOff className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-tertiary)]" />
                <span>
                  Location sharing is currently <strong className="text-[var(--text-primary)]">off</strong> for {device.name}. Phone Monitizor does not collect or display coordinates while sharing is disabled.
                </span>
              </div>
            ) : null}

            {/* Recent coordinates table */}
            {isSharing && deviceHistory.length > 0 ? (
              <div className="g-card overflow-hidden">
                <div className="border-b border-[var(--border)] px-5 py-3.5 text-[14px] font-semibold">
                  Location History ({deviceHistory.length})
                </div>
                <div className="divide-y divide-[var(--border)]">
                  {deviceHistory.slice(0, 8).map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-[13px]"
                    >
                      <span className="font-mono text-[var(--text-primary)]">
                        {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                      </span>
                      <span className="text-[var(--text-secondary)]">
                        ±{item.accuracy_meters != null ? Math.round(item.accuracy_meters) : '—'} m ·{' '}
                        {new Date(item.recorded_at).toLocaleTimeString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Right Inspector Panel */}
          <div className="space-y-4">
            <div className="g-card p-5 space-y-4">
              <label className="block text-[12px] font-medium uppercase tracking-[0.05em] text-[var(--text-secondary)]">
                Selected Device
              </label>
              <div className="space-y-2">
                {devices.map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setSelectedId(d.id)}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition-colors cursor-pointer ${
                      d.id === device.id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                    }`}
                  >
                    <PlatformIcon platform={d.platform} className="h-4 w-4 shrink-0" />
                    <span className="flex-1 truncate text-[13.5px] font-medium">{d.name}</span>
                    <StatusBadge tone={d.location_sharing_mode !== 'off' ? 'accent' : 'neutral'}>
                      {d.location_sharing_mode !== 'off' ? 'Live' : 'Off'}
                    </StatusBadge>
                  </button>
                ))}
              </div>
            </div>

            <div className="g-card p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h2 className="text-[15px] font-semibold">Sharing Status</h2>
                <StatusBadge tone={isSharing ? 'success' : 'neutral'} dot={isSharing}>
                  {isSharing ? device.location_sharing_mode.replace('_', ' ') : 'Off'}
                </StatusBadge>
              </div>

              <dl className="space-y-2.5 text-[13px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Latitude</dt>
                  <dd className="font-mono">
                    {currentLocation ? currentLocation.latitude.toFixed(6) : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Longitude</dt>
                  <dd className="font-mono">
                    {currentLocation ? currentLocation.longitude.toFixed(6) : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-[var(--text-secondary)]">Accuracy</dt>
                  <dd>
                    {currentLocation?.accuracy_meters != null
                      ? `±${Math.round(currentLocation.accuracy_meters)} m`
                      : '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="flex items-center gap-1 text-[var(--text-secondary)]">
                    <Clock className="h-3.5 w-3.5" />
                    Last updated
                  </dt>
                  <dd>{currentLocation ? formatRelativeTime(currentLocation.recorded_at) : '—'}</dd>
                </div>
              </dl>

              {canShareFromThisBrowser ? (
                <div className="space-y-2.5 border-t border-[var(--border)] pt-4">
                  <label htmlFor="duration" className="block text-[12.5px] font-medium text-[var(--text-secondary)]">
                    Duration setting
                  </label>
                  <select
                    id="duration"
                    value={selectedDuration}
                    onChange={(e) => setSelectedDuration(e.target.value)}
                    className="g-input py-2 text-[13.5px]"
                  >
                    {LOCATION_DURATION_OPTIONS.map((o) => {
                      const val = o.value === 'time_limited' ? `${o.value}:${o.minutes}` : o.value;
                      return (
                        <option key={val} value={val}>
                          {o.label}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    disabled={geoBusy}
                    onClick={() => void handleShareBrowserLocation()}
                    className="g-btn-primary w-full"
                  >
                    <Crosshair className="h-4 w-4" />
                    {geoBusy ? 'Requesting OS permission…' : 'Share my location now'}
                  </button>
                </div>
              ) : null}

              {isSharing ? (
                <button
                  type="button"
                  onClick={() => void setLocationSharing(device.id, 'off')}
                  className="g-btn-danger w-full"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop Sharing
                </button>
              ) : null}

              {geoStatus ? (
                <p className="text-[12.5px] text-[var(--text-secondary)]">{geoStatus}</p>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
