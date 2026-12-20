'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Bell,
  Camera,
  Check,
  CheckCircle2,
  KeyRound,
  LogOut,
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
  const [showSetupWizard, setShowSetupWizard] = useState(false);
  const [wizardDeviceId, setWizardDeviceId] = useState<string | null>(null);
  const [wizardNote, setWizardNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Active sharing stream started ONLY by explicit device-owner tap
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [activeStreamKind, setActiveStreamKind] = useState<'camera' | 'screen_share' | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sigRef = useRef<ReturnType<typeof createSessionSignaling> | null>(null);

  const myDevice = devices[0] ?? null;
  const myDeviceId = myDevice?.id ?? null;
  const myDeviceLocMode = myDevice?.location_sharing_mode ?? 'off';
  const pendingRequests = sessionRequests.filter((r) => r.status === 'pending');
  const activeSession = sessions.find((s) => s.status === 'active' || s.status === 'approved') ?? null;

  const lastLocSentAtRef = useRef<number>(0);

  // Continuous live GPS updates ONLY while location sharing is explicitly set to 'ongoing'
  // (device owner sees the visible banner and can tap Stop Sharing anytime).
  useEffect(() => {
    if (!myDeviceId || myDeviceLocMode !== 'ongoing' || typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
        // Throttle writes to at most once every 15 seconds to keep battery & DB usage low.
        if (now - lastLocSentAtRef.current < 15_000) return;
        lastLocSentAtRef.current = now;
        void pushLocationUpdate({
          deviceId: myDeviceId,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          sharingMode: 'ongoing',
        });
      },
      () => {
        // Ignore transient GPS timeout silently; banner stays visible.
      },
      { enableHighAccuracy: true, maximumAge: 10_000, timeout: 15_000 }
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [myDeviceId, myDeviceLocMode, pushLocationUpdate]);

  useEffect(() => {
    return () => {
      activeStream?.getTracks().forEach((t) => t.stop());
      pcRef.current?.close();
    };
  }, [activeStream]);

  function extractErrorMessage(err: unknown, fallback: string): string {
    if (err instanceof Error) return err.message;
    if (typeof err === 'object' && err !== null && 'message' in err && typeof err.message === 'string') {
      return err.message;
    }
    return fallback;
  }

  async function handleLookupCode(e: React.FormEvent) {
    e.preventDefault();
    setPairingMessage(null);
    setPairingPreview(null);
    try {
      setBusy(true);
      const found = await previewPairing(codeInput);
      if (!found) {
        setPairingMessage('Code not found, expired, already used, or belongs to this same account.');
        return;
      }
      setPairingPreview(found);
      setSelectedGrants(found.requested_permissions);
    } catch (err) {
      setPairingMessage(extractErrorMessage(err, 'Unable to check code.'));
    } finally {
      setBusy(false);
    }
  }

  async function handleApprovePairing() {
    if (!pairingPreview) return;
    try {
      setBusy(true);
      const paired = await redeemPairing({
        pairingCode: codeInput,
        deviceName: deviceName.trim() || 'My Device',
        platform: 'web',
        grantedPermissions: selectedGrants,
      });
      setPairingPreview(null);
      setCodeInput('');
      setWizardDeviceId(paired.id);
      setShowSetupWizard(true);
      setWizardNote(null);
      setPairingMessage(
        'Device paired! Complete the permission prompts below so Phone Monitizor is ready whenever you approve a request.'
      );
    } catch (err) {
      setPairingMessage(extractErrorMessage(err, 'Unable to pair device.'));
    } finally {
      setBusy(false);
    }
  }

  async function requestDeviceLocationPermission(targetDeviceId: string, ongoing: boolean) {
    setWizardNote(null);
    if (!('geolocation' in navigator)) {
      await updatePermission(targetDeviceId, 'location', false, 'disabled', 'unavailable');
      setWizardNote('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const shareMode = ongoing ? 'ongoing' : 'one_time';
        await updatePermission(
          targetDeviceId,
          'location',
          true,
          ongoing ? 'ongoing' : 'session_only',
          'granted'
        );
        await setLocationSharing(targetDeviceId, shareMode);
        await pushLocationUpdate({
          deviceId: targetDeviceId,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : null,
          sharingMode: shareMode,
        });
        setWizardNote(
          ongoing
            ? 'Location permission granted and ongoing sharing started (tap Stop Sharing anytime).'
            : 'Location permission granted and shared once.'
        );
      },
      async (err) => {
        await updatePermission(targetDeviceId, 'location', false, 'disabled', 'denied');
        setWizardNote(`Location permission declined: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  async function requestDeviceCameraPermission(targetDeviceId: string) {
    setWizardNote(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      await updatePermission(targetDeviceId, 'camera', false, 'disabled', 'unavailable');
      setWizardNote('Camera access requires HTTPS and a supported browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      // Release the camera immediately so the indicator turns back off until a real session starts.
      stream.getTracks().forEach((t) => t.stop());
      await updatePermission(targetDeviceId, 'camera', true, 'session_only', 'granted');
      setWizardNote(
        'Camera permission granted. Camera stays off until you explicitly approve a parent session request.'
      );
    } catch (err) {
      await updatePermission(targetDeviceId, 'camera', false, 'disabled', 'denied');
      setWizardNote(
        `Camera permission declined: ${err instanceof Error ? err.message : 'Unavailable'}`
      );
    }
  }

  async function requestDeviceNotificationPermission(targetDeviceId: string) {
    setWizardNote(null);
    if (typeof Notification === 'undefined') {
      await updatePermission(targetDeviceId, 'notifications', false, 'disabled', 'unavailable');
      setWizardNote('Browser notifications are unavailable on this device.');
      return;
    }
    const result = await Notification.requestPermission();
    const granted = result === 'granted';
    await updatePermission(
      targetDeviceId,
      'notifications',
      granted,
      granted ? 'ongoing' : 'disabled',
      granted ? 'granted' : 'denied'
    );
    setWizardNote(
      granted
        ? 'Session alerts enabled — you will be notified whenever a parent sends a request.'
        : 'Notification permission was declined.'
    );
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

        let lastOfferSdp: string | null = null;

        const sig = createSessionSignaling(supabase, sessionId, profile.id, async (msg) => {
          if (msg.type === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          } else if (msg.type === 'ice-candidate') {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          } else if (msg.type === 'session-control' && msg.action === 'peer-ready' && lastOfferSdp) {
            // Re-send offer if parent joined the Realtime channel after approval
            await sig.send({
              type: 'offer',
              sessionId,
              senderId: profile.id,
              senderRole: 'child',
              sdp: { type: 'offer', sdp: lastOfferSdp },
              sentAt: new Date().toISOString(),
            });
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
          lastOfferSdp = offer.sdp;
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
          <div className="flex items-center gap-2">
            {mode === 'supabase' ? (
              <form action="/auth/signout" method="post">
                <button
                  type="submit"
                  className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                  title={profile?.email ? `Sign out (${profile.email})` : 'Sign out'}
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Sign out
                </button>
              </form>
            ) : null}
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-6 px-4 pb-16 pt-6 sm:px-6">
        {/* Warning if signed in with a Parent account on the Child pairing page */}
        {mode === 'supabase' && profile?.role === 'parent' ? (
          <section className="g-card border-[var(--warning)]/40 bg-[var(--warning-soft)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13.5px] text-[var(--text-primary)]">
                <strong>You&apos;re signed in as Parent</strong> ({profile.email}). To pair a child&apos;s phone, sign out here and sign in with a separate <strong>Child</strong> account.
              </div>
              <form action="/auth/signout" method="post">
                <button type="submit" className="g-btn-secondary py-1.5 px-3.5 text-[13px]">
                  Switch to Child Login
                </button>
              </form>
            </div>
          </section>
        ) : null}

        {/* Primary Pairing Box at the TOP when this device is not paired yet */}
        {!myDevice ? (
          <section className="g-card border-[var(--accent)]/30 p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                <KeyRound className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-[20px] font-semibold">Pair with a Parent Account</h1>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  Type the 8-character code shown in your parent&apos;s dashboard.
                </p>
              </div>
            </div>

            <form onSubmit={handleLookupCode} className="flex flex-wrap gap-3">
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(formatPairingCode(e.target.value))}
                placeholder="XXXX-XXXX"
                className="g-input flex-1 min-w-[180px] font-mono text-[19px] tracking-[0.08em] uppercase"
                maxLength={9}
                required
              />
              <button type="submit" disabled={busy} className="g-btn-primary px-6">
                {busy ? 'Checking…' : 'Review Invitation'}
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
                  <label htmlFor="child-dev-name-top" className="mb-1 block text-[13px] font-medium">
                    Name for this device
                  </label>
                  <input
                    id="child-dev-name-top"
                    type="text"
                    className="g-input bg-[var(--surface)]"
                    value={deviceName}
                    onChange={(e) => setDeviceName(e.target.value)}
                  />
                </div>

                <div className="space-y-2">
                  <div className="text-[13px] font-medium">Permissions requested:</div>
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
                    Approve &amp; Pair Device
                  </button>
                </div>
              </div>
            ) : null}

            {pairingMessage ? (
              <p className="text-[13px] text-[var(--text-secondary)]">{pairingMessage}</p>
            ) : null}
          </section>
        ) : null}
        {/* Visible Ongoing Location Sharing Banner */}
        {myDevice && myDevice.location_sharing_mode === 'ongoing' ? (
          <section className="rounded-3xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-[var(--accent)] animate-live-dot" />
                <div>
                  <h2 className="text-[15.5px] font-semibold text-[var(--text-primary)]">
                    Live location sharing is ON
                  </h2>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Your paired parent can view your current exact pin anytime while this page is open.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void setLocationSharing(myDevice.id, 'off')}
                className="g-btn-danger py-2 px-4 text-[13px]"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Location Sharing
              </button>
            </div>
          </section>
        ) : null}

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

        {/* Post-Pairing Guided Permission Setup */}
        {showSetupWizard && (devices.find((d) => d.id === wizardDeviceId) ?? myDevice) ? (() => {
          const setupDevice = devices.find((d) => d.id === wizardDeviceId) ?? myDevice!;
          const locPerm = setupDevice.permissions.find((p) => p.feature === 'location');
          const camPerm = setupDevice.permissions.find((p) => p.feature === 'camera');
          const notifPerm = setupDevice.permissions.find((p) => p.feature === 'notifications');
          const screenPerm = setupDevice.permissions.find((p) => p.feature === 'screen_share');

          return (
            <section className="g-card border-[var(--accent)]/40 p-6 space-y-5 animate-fade-up">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[var(--accent)]">
                    Post-pairing setup
                  </div>
                  <h2 className="mt-1 text-[20px] font-semibold">
                    Grant device permissions for {setupDevice.name}
                  </h2>
                  <p className="mt-1 text-[13.5px] text-[var(--text-secondary)]">
                    Approve each OS permission below. Camera and screen sharing still ask your confirmation before every live session and always display native OS indicators.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSetupWizard(false)}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--surface-muted)] text-[var(--text-secondary)] cursor-pointer"
                  aria-label="Close permission setup"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                        Location Permission
                        {locPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Share location one time or ongoing until you stop it.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void requestDeviceLocationPermission(setupDevice.id, false)}
                      className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                    >
                      Share Once
                    </button>
                    <button
                      type="button"
                      onClick={() => void requestDeviceLocationPermission(setupDevice.id, true)}
                      className="g-btn-primary py-1.5 px-3 text-[12.5px]"
                    >
                      Allow Ongoing
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Camera className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                        Camera Permission
                        {camPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Pre-authorizes the OS camera prompt; camera stays off until you approve a session.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void requestDeviceCameraPermission(setupDevice.id)}
                    className="g-btn-primary py-1.5 px-3.5 text-[12.5px]"
                  >
                    {camPerm?.os_permission_status === 'granted' ? 'Granted' : 'Allow Camera'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Bell className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                        Session Alerts
                        {notifPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Get notified whenever your parent requests camera, screen, or location help.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void requestDeviceNotificationPermission(setupDevice.id)}
                    className="g-btn-primary py-1.5 px-3.5 text-[12.5px]"
                  >
                    {notifPerm?.os_permission_status === 'granted' ? 'Granted' : 'Allow Alerts'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <MonitorUp className="mt-0.5 h-5 w-5 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-2 text-[14.5px] font-semibold">
                        Screen Mirroring
                        <StatusBadge tone={screenPerm?.is_granted ? 'success' : 'neutral'}>
                          {screenPerm?.is_granted ? 'Enabled' : 'Off'}
                        </StatusBadge>
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Android (`MediaProjection`), iOS (`ReplayKit`), and desktop browsers always show the system screen-capture prompt when a session starts — it cannot be permanently pre-granted silently.
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    checked={screenPerm?.is_granted ?? false}
                    label="Allow screen sharing requests"
                    onChange={(next) =>
                      void updatePermission(
                        setupDevice.id,
                        'screen_share',
                        next,
                        next ? 'session_only' : 'disabled'
                      )
                    }
                  />
                </div>
              </div>

              {wizardNote ? (
                <p className="text-[13px] text-[var(--text-primary)]">{wizardNote}</p>
              ) : null}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setShowSetupWizard(false)}
                  className="g-btn-primary"
                >
                  Done
                </button>
              </div>
            </section>
          );
        })() : null}

        {/* Connected Parent Card (only shown once paired) */}
        {myDevice ? (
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
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setWizardDeviceId(myDevice.id);
                    setShowSetupWizard(true);
                  }}
                  className="g-btn-secondary py-1.5 px-3.5 text-[13px]"
                >
                  Run OS Permission Setup
                </button>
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
        ) : null}

        {/* Pair another parent account (shown at bottom only after already paired) */}
        {myDevice ? (
        <section className="g-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-[var(--accent)]" />
            <h2 className="text-[17px] font-semibold">Pair Another Code</h2>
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
        ) : null}
      </main>
    </div>
  );
}
