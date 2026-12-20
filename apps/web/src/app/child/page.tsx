'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Camera,
  Check,
  KeyRound,
  MapPin,
  MonitorUp,
  ShieldCheck,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  PERMISSION_META,
  formatPairingCode,
  type PermissionFeature,
} from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { createClient } from '@/lib/supabase/client';
import { createSessionSignaling, getIceServers, makeControlSignal } from '@/lib/webrtc';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';
import { StatusBadge, ToggleSwitch } from '@/components/ui';

export default function ChildDevicePage() {
  const {
    mode,
    profile,
    devices,
    sessionRequests,
    sessions,
    previewPairing,
    redeemPairing,
    respondToRequest,
    stopSession,
    updatePermission,
    disconnectDevice,
    setLocationSharing,
    pushLocationUpdate,
  } = useAppData();

  const [codeInput, setCodeInput] = useState('');
  const [deviceName, setDeviceName] = useState('My Device');
  const [pairingPreview, setPairingPreview] = useState<{
    pairing_id: string;
    parent_name: string;
    parent_email: string;
    requested_permissions: PermissionFeature[];
    expires_at: string;
  } | null>(null);
  const [selectedGrants, setSelectedGrants] = useState<PermissionFeature[]>([]);
  const [pairingMessage, setPairingMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Active sharing stream started ONLY by explicit device-owner tap
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [activeStreamKind, setActiveStreamKind] = useState<'camera' | 'screen_share' | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sigRef = useRef<ReturnType<typeof createSessionSignaling> | null>(null);

  const myDevice = devices[0] ?? null;
  const pendingRequests = sessionRequests.filter((r) => r.status === 'pending');
  const activeSession = sessions.find((s) => s.status === 'active' || s.status === 'approved') ?? null;

  useEffect(() => {
    return () => {
      activeStream?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, [activeStream]);

  async function handleLookupCode(e: React.FormEvent) {
    e.preventDefault();
    setPairingMessage(null);
    setPairingPreview(null);
    try {
      setBusy(true);
      const found = await previewPairing(codeInput);
      if (!found) {
        setPairingMessage('Code not found, expired, or already used.');
        return;
      }
      setPairingPreview(found);
      setSelectedGrants(found.requested_permissions);
    } catch (err) {
      setPairingMessage(err instanceof Error ? err.message : 'Unable to check code.');
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovePairing() {
    if (!pairingPreview) return;
    try {
      setBusy(true);
      await redeemPairing({
        pairingCode: codeInput,
        deviceName: deviceName.trim() || 'My Device',
        platform: 'web',
        grantedPermissions: selectedGrants,
      });
      setPairingPreview(null);
      setCodeInput('');
      setPairingMessage('Device paired successfully with your selected permissions.');
    } catch (err) {
      setPairingMessage(err instanceof Error ? err.message : 'Unable to pair device.');
    } finally {
      setBusy(false);
    }
  }

  async function handleStartApprovedStream(sessionId: string, kind: 'camera' | 'screen_share') {
    let stream: MediaStream;
    if (kind === 'camera') {
      stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
    } else {
      stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
    }

    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      void handleStopAllSharing(sessionId, 'Stopped from OS sharing indicator');
    });

    setActiveStream(stream);
    setActiveStreamKind(kind);
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    // Broadcast WebRTC offer across Supabase Realtime if connected
    if (mode === 'supabase' && profile) {
      const supabase = createClient();
      if (supabase) {
        const pc = new RTCPeerConnection({ iceServers: getIceServers() });
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        const sig = createSessionSignaling(supabase, sessionId, profile.id, async (msg) => {
          if (msg.type === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          } else if (msg.type === 'ice-candidate') {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          } else if (msg.type === 'session-control' && msg.action === 'stop') {
            await handleStopAllSharing(sessionId, 'Parent ended session');
          }
        });
        sigRef.current = sig;

        pc.onicecandidate = (event) => {
          if (event.candidate) {
            void sig.send({
              type: 'ice-candidate',
              sessionId,
              senderId: profile.id,
              senderRole: 'child',
              candidate: event.candidate.toJSON() as {
                candidate: string;
                sdpMid: string | null;
                sdpMLineIndex: number | null;
              },
              sentAt: new Date().toISOString(),
            });
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (offer.sdp) {
          await sig.send({
            type: 'offer',
            sessionId,
            senderId: profile.id,
            senderRole: 'child',
            sdp: { type: 'offer', sdp: offer.sdp },
            sentAt: new Date().toISOString(),
          });
        }
      }
    }
  }

  async function handleRespond(requestId: string, kind: 'camera' | 'screen_share' | 'location', decision: 'approve' | 'decline') {
    const created = await respondToRequest(requestId, decision);
    if (decision === 'approve' && created) {
      if (kind === 'camera' || kind === 'screen_share') {
        try {
          await handleStartApprovedStream(created.id, kind);
        } catch {
          // If OS prompt declined, keep session stopped transparently
          await stopSession(created.id, 'OS permission prompt declined');
        }
      } else if (kind === 'location' && myDevice && 'geolocation' in navigator) {
        navigator.geolocation.getCurrentPosition(async (pos) => {
          await setLocationSharing(myDevice.id, 'one_time');
          await pushLocationUpdate({
            deviceId: myDevice.id,
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: pos.coords.accuracy,
            sharingMode: 'one_time',
          });
        });
      }
    }
  }

  async function handleStopAllSharing(sessionId?: string, reason = 'Stopped by device owner') {
    activeStream?.getTracks().forEach((t) => t.stop());
    setActiveStream(null);
    setActiveStreamKind(null);
    if (localVideoRef.current) localVideoRef.current.srcObject = null;

    if (sessionId && profile && sigRef.current) {
      await sigRef.current.send(makeControlSignal(sessionId, profile.id, 'child', 'stop'));
      await sigRef.current.close();
      sigRef.current = null;
    }
    pcRef.current?.close();
    pcRef.current = null;

    if (sessionId) {
      await stopSession(sessionId, reason);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="g-glass sticky top-0 z-20 border-b border-[var(--border)]">
        <div className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href="/overview"
              className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              aria-label="Back to parent dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <BrandMark subtitle="Device Owner View" />
          </div>
          <ThemeToggle />
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-16 pt-6 sm:px-6">
        {/* Unmistakable Active Session Banner */}
        {activeSession || activeStream ? (
          <section className="rounded-3xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-[var(--danger)] animate-live-dot" />
                <div>
                  <h2 className="text-[17px] font-semibold text-[var(--text-primary)]">
                    Sharing {(activeStreamKind ?? activeSession?.session_type ?? 'session').replace('_', ' ')} right now
                  </h2>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    You are in control. Tap Stop Sharing to end immediately.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void handleStopAllSharing(activeSession?.id)}
                className="g-btn-danger px-5 py-2.5 text-[14.5px]"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Stop Sharing
              </button>
            </div>
            {activeStream ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="max-h-56 w-full rounded-2xl bg-black object-cover"
              />
            ) : null}
          </section>
        ) : null}

        {/* Incoming Session Approval Requests */}
        {pendingRequests.length > 0 ? (
          <section className="space-y-3">
            <h2 className="text-[18px] font-semibold">Pending Approval Requests</h2>
            {pendingRequests.map((req) => (
              <div key={req.id} className="g-card p-6 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    {req.session_type === 'camera' ? (
                      <Camera className="h-5 w-5" />
                    ) : req.session_type === 'screen_share' ? (
                      <MonitorUp className="h-5 w-5" />
                    ) : (
                      <MapPin className="h-5 w-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-[16px] font-semibold">
                      Parent requested {req.session_type.replace('_', ' ')} access
                    </h3>
                    <p className="text-[13.5px] text-[var(--text-secondary)]">
                      Reason: &ldquo;{req.reason}&rdquo;
                    </p>
                    <p className="text-[12.5px] text-[var(--text-tertiary)]">
                      Maximum duration: {req.requested_duration_minutes} minutes · Native OS permission indicator will stay visible.
                    </p>
                  </div>
                </div>

                {/* Equal-weight Approve and Decline buttons (no deceptive dark patterns) */}
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleRespond(req.id, req.session_type, 'decline')}
                    className="g-btn-secondary py-2.5 text-[14.5px]"
                  >
                    <X className="h-4 w-4" />
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRespond(req.id, req.session_type, 'approve')}
                    className="g-btn-primary py-2.5 text-[14.5px]"
                  >
                    <Check className="h-4 w-4" />
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* Connected Parent Card */}
        <section className="g-card p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[var(--success-soft)] text-[var(--success)]">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-[19px] font-semibold">
                  {myDevice ? `Connected: ${myDevice.name}` : 'No parent connected yet'}
                </h1>
                <p className="text-[13.5px] text-[var(--text-secondary)]">
                  {myDevice
                    ? 'You can review permissions, stop active sessions, or disconnect anytime.'
                    : 'Enter an 8-character pairing code from your parent to connect.'}
                </p>
              </div>
            </div>
            <StatusBadge tone={myDevice ? 'success' : 'neutral'} dot={Boolean(myDevice)}>
              {myDevice ? 'Paired' : 'Unpaired'}
            </StatusBadge>
          </div>

          {myDevice ? (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2">
              {(['location', 'camera', 'screen_share', 'notifications'] as PermissionFeature[]).map(
                (feat) => {
                  const perm = myDevice.permissions.find((p) => p.feature === feat);
                  const granted = perm?.is_granted ?? false;
                  return (
                    <div key={feat} className="flex items-center justify-between gap-4 py-3.5">
                      <div>
                        <div className="text-[14.5px] font-medium">{PERMISSION_META[feat].label}</div>
                        <div className="text-[12.5px] text-[var(--text-secondary)]">
                          {PERMISSION_META[feat].description}
                        </div>
                      </div>
                      <ToggleSwitch
                        checked={granted}
                        label={`Allow ${PERMISSION_META[feat].label}`}
                        onChange={(next) =>
                          void updatePermission(
                            myDevice.id,
                            feat,
                            next,
                            next
                              ? feat === 'location' || feat === 'notifications'
                                ? 'ongoing'
                                : 'session_only'
                              : 'disabled'
                          )
                        }
                      />
                    </div>
                  );
                }
              )}
              <div className="flex justify-end pt-4">
                <button
                  type="button"
                  onClick={() => void disconnectDevice(myDevice.id)}
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--danger)] hover:underline cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Disconnect Device
                </button>
              </div>
            </div>
          ) : null}
        </section>

        {/* Enter Pairing Code */}
        <section className="g-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="text-[17px] font-semibold">Pair with a Parent Account</h2>
          </div>

          <form onSubmit={handleLookupCode} className="flex flex-wrap gap-3">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(formatPairingCode(e.target.value))}
              placeholder="XXXX-XXXX"
              className="g-input flex-1 min-w-[180px] font-mono text-[17px] tracking-[0.08em] uppercase"
              maxLength={9}
              required
            />
            <button type="submit" disabled={busy} className="g-btn-primary">
              Review Invitation
            </button>
          </form>

          {pairingPreview ? (
            <div className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 space-y-4">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--accent)]">
                  Verify parent identity before approving
                </div>
                <div className="mt-1 text-[16px] font-semibold">{pairingPreview.parent_name}</div>
                <div className="text-[13px] text-[var(--text-secondary)]">
                  {pairingPreview.parent_email}
                </div>
              </div>

              <div>
                <label htmlFor="child-dev-name" className="mb-1 block text-[13px] font-medium">
                  Name for this device
                </label>
                <input
                  id="child-dev-name"
                  type="text"
                  className="g-input bg-[var(--surface)]"
                  value={deviceName}
                  onChange={(e) => setDeviceName(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <div className="text-[13px] font-medium">Choose permissions to allow:</div>
                {pairingPreview.requested_permissions.map((feat) => (
                  <label key={feat} className="flex items-center gap-2.5 text-[13.5px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedGrants.includes(feat)}
                      onChange={() =>
                        setSelectedGrants((prev) =>
                          prev.includes(feat) ? prev.filter((x) => x !== feat) : [...prev, feat]
                        )
                      }
                      className="h-4 w-4 accent-[#007AFF]"
                    />
                    <span>{PERMISSION_META[feat].label}</span>
                  </label>
                ))}
              </div>

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setPairingPreview(null)}
                  className="g-btn-secondary flex-1"
                >
                  Decline
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleApprovePairing()}
                  className="g-btn-primary flex-1"
                >
                  Approve Pairing
                </button>
              </div>
            </div>
          ) : null}

          {pairingMessage ? (
            <p className="text-[13px] text-[var(--text-secondary)]">{pairingMessage}</p>
          ) : null}
        </section>
      </main>
    </div>
  );
}
