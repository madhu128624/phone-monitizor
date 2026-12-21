'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  Camera,
  Check,
  CheckCircle2,
  KeyRound,
  LogOut,
  MapPin,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  PERMISSION_META,
  formatPairingCode,
  type CameraFacing,
  type PermissionFeature,
} from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { useTheme } from '@/components/theme-provider';
import { createClient } from '@/lib/supabase/client';
import { createSessionSignaling, fetchIceServers, makeControlSignal } from '@/lib/webrtc';
import { BrandMark } from '@/components/brand-mark';
import { ThemeToggle } from '@/components/theme-toggle';
import { StatusBadge, ToggleSwitch } from '@/components/ui';

const CHILD_FEATURES: PermissionFeature[] = ['location', 'camera', 'notifications'];

export default function ChildDevicePage() {
  const {
    mode,
    profile,
    devices,
    sessionRequests,
    sessions,
    notificationPrefs,
    previewPairing,
    redeemPairing,
    respondToRequest,
    stopSession,
    updatePermission,
    disconnectDevice,
    setLocationSharing,
    pushLocationUpdate,
    updateNotificationPrefs,
  } = useAppData();

  const { mode: themeMode, setMode: setThemeMode } = useTheme();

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
  const [optionNote, setOptionNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Active camera stream started ONLY after explicit device-owner approval
  const [activeStream, setActiveStream] = useState<MediaStream | null>(null);
  const [cameraFacing, setCameraFacing] = useState<CameraFacing>('front');
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sigRef = useRef<ReturnType<typeof createSessionSignaling> | null>(null);

  const myDevice = devices[0] ?? null;
  const myDeviceId = myDevice?.id ?? null;
  const myDeviceLocMode = myDevice?.location_sharing_mode ?? 'off';
  const pendingRequests = sessionRequests.filter((r) => r.status === 'pending');
  const activeSession =
    sessions.find((s) => s.status === 'active' || s.status === 'approved') ?? null;

  const lastLocSentAtRef = useRef<number>(0);

  // Continuous live GPS updates ONLY while location sharing is explicitly set to 'ongoing'
  useEffect(() => {
    if (
      !myDeviceId ||
      myDeviceLocMode !== 'ongoing' ||
      typeof navigator === 'undefined' ||
      !('geolocation' in navigator)
    ) {
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const now = Date.now();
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
      await redeemPairing({
        pairingCode: codeInput,
        deviceName: deviceName.trim() || 'My Device',
        platform: 'web',
        grantedPermissions: selectedGrants,
      });
      setPairingPreview(null);
      setCodeInput('');
      setPairingMessage('Device paired! Review accessibility & permission options below.');
    } catch (err) {
      setPairingMessage(extractErrorMessage(err, 'Unable to pair device.'));
    } finally {
      setBusy(false);
    }
  }

  async function requestDeviceLocationPermission(targetDeviceId: string, ongoing: boolean) {
    setOptionNote(null);
    if (!('geolocation' in navigator)) {
      await updatePermission(targetDeviceId, 'location', false, 'disabled', 'unavailable');
      setOptionNote('Geolocation is not supported in this browser.');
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
        setOptionNote(
          ongoing
            ? 'Location access granted and ongoing sharing started (tap Stop anytime).'
            : 'Location access granted and shared once.'
        );
      },
      async (err) => {
        await updatePermission(targetDeviceId, 'location', false, 'disabled', 'denied');
        setOptionNote(`Location permission declined: ${err.message}`);
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  }

  async function requestDeviceCameraPermission(targetDeviceId: string) {
    setOptionNote(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      await updatePermission(targetDeviceId, 'camera', false, 'disabled', 'unavailable');
      setOptionNote('Camera access requires HTTPS and a supported browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      stream.getTracks().forEach((t) => t.stop());
      await updatePermission(targetDeviceId, 'camera', true, 'session_only', 'granted');
      setOptionNote(
        'Camera permission granted. Camera stays off until you approve a session request.'
      );
    } catch (err) {
      await updatePermission(targetDeviceId, 'camera', false, 'disabled', 'denied');
      setOptionNote(
        `Camera permission declined: ${err instanceof Error ? err.message : 'Unavailable'}`
      );
    }
  }

  async function requestDeviceNotificationPermission(targetDeviceId: string) {
    setOptionNote(null);
    if (typeof Notification === 'undefined') {
      await updatePermission(targetDeviceId, 'notifications', false, 'disabled', 'unavailable');
      setOptionNote('Browser notifications are unavailable on this device.');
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
    setOptionNote(
      granted
        ? 'Session alerts enabled — you will be notified whenever your parent requests help.'
        : 'Notification permission was declined.'
    );
  }

  async function handleStartCameraStream(sessionId: string, facing: CameraFacing = 'front') {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing === 'rear' ? 'environment' : 'user' },
      audio: false,
    });

    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      void handleStopAllSharing(sessionId, 'Stopped from OS camera indicator');
    });

    setCameraFacing(facing);
    setActiveStream(stream);
    if (localVideoRef.current) localVideoRef.current.srcObject = stream;

    if (mode === 'supabase' && profile) {
      const supabase = createClient();
      if (supabase) {
        const ice = await fetchIceServers();
        const pc = new RTCPeerConnection({ iceServers: ice.iceServers });
        pcRef.current = pc;
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));

        let lastOfferSdp: string | null = null;

        const sig = createSessionSignaling(supabase, sessionId, profile.id, async (msg) => {
          if (msg.type === 'answer') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
          } else if (msg.type === 'ice-candidate') {
            await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
          } else if (msg.type === 'session-control' && msg.action === 'peer-ready' && lastOfferSdp) {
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

  async function handleFlipCamera() {
    if (!activeStream || !activeSession) return;
    const nextFacing: CameraFacing = cameraFacing === 'front' ? 'rear' : 'front';
    const nextStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: nextFacing === 'rear' ? 'environment' : 'user' },
      audio: false,
    });
    const nextTrack = nextStream.getVideoTracks()[0];
    const sender = pcRef.current?.getSenders().find((s) => s.track?.kind === 'video');
    if (sender && nextTrack) {
      await sender.replaceTrack(nextTrack);
    }
    activeStream.getTracks().forEach((t) => t.stop());
    setCameraFacing(nextFacing);
    setActiveStream(nextStream);
    if (localVideoRef.current) localVideoRef.current.srcObject = nextStream;
  }

  async function handleRespond(
    requestId: string,
    kind: 'camera' | 'location',
    decision: 'approve' | 'decline',
    preferredFacing?: CameraFacing | null
  ) {
    const created = await respondToRequest(requestId, decision);
    if (decision === 'approve' && created) {
      if (kind === 'camera') {
        try {
          await handleStartCameraStream(created.id, preferredFacing ?? 'front');
        } catch {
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

  const locPerm = myDevice?.permissions.find((p) => p.feature === 'location');
  const camPerm = myDevice?.permissions.find((p) => p.feature === 'camera');
  const notifPerm = myDevice?.permissions.find((p) => p.feature === 'notifications');

  // If signed in with a Parent account in live Supabase mode, do not mix Parent & Child UI.
  if (mode === 'supabase' && profile?.role === 'parent') {
    return (
      <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
        <header className="g-glass sticky top-0 z-20 border-b border-[var(--border)]">
          <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4 sm:px-6">
            <BrandMark subtitle="Child Device" />
            <ThemeToggle />
          </div>
        </header>

        <main className="mx-auto max-w-lg px-4 pt-12 sm:px-6">
          <div className="g-card p-6 sm:p-7 space-y-4">
            <h1 className="text-[20px] font-semibold tracking-[-0.02em]">
              Signed in as Parent
            </h1>
            <p className="text-[14px] leading-relaxed text-[var(--text-secondary)]">
              You are currently signed in with your Parent account (
              <strong className="text-[var(--text-primary)]">{profile.email}</strong>). Switch to a
              separate Child account on this phone to enter a pairing code and configure device
              options.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <form action="/auth/signout?role=child" method="post">
                <button type="submit" className="g-btn-primary">
                  <LogOut className="h-4 w-4" />
                  Switch to Child Login
                </button>
              </form>
              <Link href="/devices" className="g-btn-secondary">
                Open Parent Dashboard
              </Link>
            </div>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text-primary)]">
      <header className="g-glass sticky top-0 z-20 border-b border-[var(--border)]">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-4 sm:px-6">
          <BrandMark subtitle="Child Device" />
          <div className="flex items-center gap-2">
            {mode === 'supabase' ? (
              <form action="/auth/signout?role=child" method="post">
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

      <main className="mx-auto max-w-2xl space-y-5 px-4 pb-16 pt-6 sm:px-6">
        {/* Active Location Banner */}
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
                    Your paired parent can view your exact pin while sharing stays enabled.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void setLocationSharing(myDevice.id, 'off')}
                className="g-btn-danger py-2 px-4 text-[13px]"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Sharing
              </button>
            </div>
          </section>
        ) : null}

        {/* Active Camera Session Banner */}
        {activeSession || activeStream ? (
          <section className="rounded-3xl border border-[var(--danger)]/40 bg-[var(--danger-soft)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="h-3 w-3 rounded-full bg-[var(--danger)] animate-live-dot" />
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--text-primary)]">
                    Camera session active ({cameraFacing === 'rear' ? 'Rear' : 'Front'})
                  </h2>
                  <p className="text-[13px] text-[var(--text-secondary)]">
                    Tap Stop Camera Sharing anytime to end immediately.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                {activeStream ? (
                  <button
                    type="button"
                    onClick={() => void handleFlipCamera()}
                    className="g-btn-secondary py-2 px-3.5 text-[13px]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Flip
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void handleStopAllSharing(activeSession?.id)}
                  className="g-btn-danger px-4 py-2 text-[13.5px]"
                >
                  <Square className="h-3.5 w-3.5 fill-current" />
                  Stop Camera Sharing
                </button>
              </div>
            </div>
            {activeStream ? (
              <video
                ref={localVideoRef}
                autoPlay
                playsInline
                muted
                className="max-h-52 w-full rounded-2xl bg-black object-cover"
              />
            ) : null}
          </section>
        ) : null}

        {/* Pending Approval Requests */}
        {pendingRequests.length > 0 ? (
          <section className="space-y-3">
            {pendingRequests.map((req) => (
              <div key={req.id} className="g-card p-5 space-y-4">
                <div className="flex items-start gap-3.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)]">
                    {req.session_type === 'camera' ? (
                      <Camera className="h-5 w-5" />
                    ) : (
                      <MapPin className="h-5 w-5" />
                    )}
                  </div>
                  <div className="space-y-1">
                    <h2 className="text-[15.5px] font-semibold">
                      Parent requested {req.session_type.replace('_', ' ')} access
                    </h2>
                    <p className="text-[13.5px] text-[var(--text-secondary)]">
                      Reason: &ldquo;{req.reason}&rdquo;
                    </p>
                    <p className="text-[12px] text-[var(--text-tertiary)]">
                      Max {req.requested_duration_minutes} minutes · Native OS indicator stays visible.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => void handleRespond(req.id, req.session_type, 'decline')}
                    className="g-btn-secondary py-2 text-[14px]"
                  >
                    <X className="h-4 w-4" />
                    Decline
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void handleRespond(req.id, req.session_type, 'approve', req.camera_facing)
                    }
                    className="g-btn-primary py-2 text-[14px]"
                  >
                    <Check className="h-4 w-4" />
                    Approve
                  </button>
                </div>
              </div>
            ))}
          </section>
        ) : null}

        {/* 1. Enter Pairing Code */}
        <section className="g-card p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
                {myDevice ? <ShieldCheck className="h-5 w-5" /> : <KeyRound className="h-5 w-5" />}
              </div>
              <div>
                <h1 className="text-[18px] font-semibold">Enter Pairing Code</h1>
                <p className="text-[13px] text-[var(--text-secondary)]">
                  {myDevice
                    ? `Connected to ${myDevice.name}. Enter another code anytime to add a link.`
                    : 'Type the 8-character invitation code from your parent’s dashboard.'}
                </p>
              </div>
            </div>
            <StatusBadge tone={myDevice ? 'success' : 'neutral'} dot={Boolean(myDevice)}>
              {myDevice ? 'Paired' : 'Unpaired'}
            </StatusBadge>
          </div>

          <form onSubmit={handleLookupCode} className="flex flex-wrap gap-3">
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(formatPairingCode(e.target.value))}
              placeholder="XXXX-XXXX"
              className="g-input flex-1 min-w-[180px] font-mono text-[18px] tracking-[0.08em] uppercase"
              maxLength={9}
              required
            />
            <button type="submit" disabled={busy} className="g-btn-primary px-5">
              {busy ? 'Checking…' : 'Review Code'}
            </button>
          </form>

          {pairingPreview ? (
            <div className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-5 space-y-4">
              <div>
                <div className="text-[12px] font-semibold uppercase tracking-[0.05em] text-[var(--accent)]">
                  Parent Account
                </div>
                <div className="mt-1 text-[16px] font-semibold">{pairingPreview.parent_name}</div>
                <div className="text-[13px] text-[var(--text-secondary)]">
                  {pairingPreview.parent_email}
                </div>
              </div>

              <div>
                <label htmlFor="child-dev-name" className="mb-1 block text-[13px] font-medium">
                  Device name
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
                <div className="text-[13px] font-medium">Permissions requested:</div>
                {pairingPreview.requested_permissions.map((feat) => {
                  const meta = PERMISSION_META[feat];
                  if (!meta) return null;
                  return (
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
                      <span>{meta.label}</span>
                    </label>
                  );
                })}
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
                  Approve &amp; Pair
                </button>
              </div>
            </div>
          ) : null}

          {pairingMessage ? (
            <p className="text-[13px] text-[var(--text-secondary)]">{pairingMessage}</p>
          ) : null}
        </section>

        {/* 2. Accessibility & Permission Options */}
        <section className="g-card p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--accent-soft)] text-[var(--accent)]">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold">Accessibility &amp; Permission Options</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Grant device permissions and manage what this phone shares. OS indicators stay visible.
              </p>
            </div>
          </div>

          {!myDevice ? (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/50 p-4 text-[13.5px] text-[var(--text-secondary)]">
              Pair this device above to activate OS permission prompts and switches for Location, Camera, and Alerts.
            </div>
          ) : (
            <div className="space-y-4">
              {/* Native OS Permission Prompts */}
              <div className="divide-y divide-[var(--border)] rounded-2xl border border-[var(--border)] bg-[var(--surface-muted)]/40">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-1.5 text-[14.5px] font-medium">
                        Location Access
                        {locPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Share exact coordinates once or continuously.
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void requestDeviceLocationPermission(myDevice.id, false)}
                      className="g-btn-secondary py-1.5 px-3 text-[12.5px]"
                    >
                      Share Once
                    </button>
                    <button
                      type="button"
                      onClick={() => void requestDeviceLocationPermission(myDevice.id, true)}
                      className="g-btn-primary py-1.5 px-3 text-[12.5px]"
                    >
                      Allow Ongoing
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Camera className="mt-0.5 h-4 w-4 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-1.5 text-[14.5px] font-medium">
                        Camera Access
                        {camPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Native camera permission with visible OS privacy dot.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void requestDeviceCameraPermission(myDevice.id)}
                    className="g-btn-primary py-1.5 px-3.5 text-[12.5px]"
                  >
                    {camPerm?.os_permission_status === 'granted' ? 'Granted' : 'Allow Camera'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="flex items-start gap-3">
                    <Bell className="mt-0.5 h-4 w-4 text-[var(--accent)]" />
                    <div>
                      <div className="flex items-center gap-1.5 text-[14.5px] font-medium">
                        Session Alerts
                        {notifPerm?.os_permission_status === 'granted' ? (
                          <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                        ) : null}
                      </div>
                      <p className="text-[12.5px] text-[var(--text-secondary)]">
                        Get notified whenever camera or pairing activity happens.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void requestDeviceNotificationPermission(myDevice.id)}
                    className="g-btn-primary py-1.5 px-3.5 text-[12.5px]"
                  >
                    {notifPerm?.os_permission_status === 'granted' ? 'Granted' : 'Allow Alerts'}
                  </button>
                </div>
              </div>

              {/* Scope Toggles */}
              <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-1">
                {CHILD_FEATURES.map((feat) => {
                  const perm = myDevice.permissions.find((p) => p.feature === feat);
                  const granted = perm?.is_granted ?? false;
                  return (
                    <div key={feat} className="flex items-center justify-between gap-4 py-3">
                      <div>
                        <div className="text-[14px] font-medium">{PERMISSION_META[feat].label}</div>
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
                })}
              </div>

              {optionNote ? (
                <p className="text-[13px] text-[var(--accent)]">{optionNote}</p>
              ) : null}
            </div>
          )}
        </section>

        {/* 3. App Settings */}
        <section className="g-card p-6 space-y-5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-[var(--text-primary)]">
              <Settings className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-[18px] font-semibold">App Settings</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Display, notifications, and device account controls.
              </p>
            </div>
          </div>

          {/* Appearance */}
          <div className="space-y-2 border-t border-[var(--border)] pt-4">
            <div className="text-[13.5px] font-medium">Appearance</div>
            <div className="grid grid-cols-3 gap-2">
              {(['light', 'dark', 'system'] as const).map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setThemeMode(opt)}
                  className={`rounded-xl border px-3 py-2 text-[13px] font-medium capitalize transition-colors cursor-pointer ${
                    themeMode === opt
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border)] hover:bg-[var(--surface-muted)]'
                  }`}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Alert Preferences */}
          <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] pt-2">
            {(
              [
                {
                  key: 'camera_requests',
                  label: 'Camera Request Alerts',
                  desc: 'Notify when parent requests a live camera session.',
                },
                {
                  key: 'permission_revoked',
                  label: 'Permission Change Alerts',
                  desc: 'Notify when permissions are changed or revoked.',
                },
                {
                  key: 'push_enabled',
                  label: 'Device Notifications',
                  desc: 'Deliver session alerts to this device.',
                },
              ] as const
            ).map(({ key, label, desc }) => (
              <div key={key} className="flex items-center justify-between gap-4 py-3">
                <div>
                  <div className="text-[14px] font-medium">{label}</div>
                  <div className="text-[12.5px] text-[var(--text-secondary)]">{desc}</div>
                </div>
                <ToggleSwitch
                  checked={notificationPrefs[key]}
                  label={label}
                  onChange={(next) => void updateNotificationPrefs({ [key]: next })}
                />
              </div>
            ))}
          </div>

          {/* Account & Disconnect */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
            <div className="text-[13px] text-[var(--text-secondary)]">
              Signed in as{' '}
              <strong className="text-[var(--text-primary)]">
                {profile?.email ?? 'Child / Device Account'}
              </strong>
            </div>
            <div className="flex flex-wrap items-center gap-4">
              {myDevice ? (
                <button
                  type="button"
                  onClick={() => void disconnectDevice(myDevice.id)}
                  className="inline-flex items-center gap-1.5 text-[13.5px] font-medium text-[var(--danger)] hover:underline cursor-pointer"
                >
                  <Trash2 className="h-4 w-4" />
                  Disconnect Parent
                </button>
              ) : null}
              {mode === 'supabase' ? (
                <form action="/auth/signout?role=child" method="post">
                  <button type="submit" className="g-btn-secondary py-1.5 px-3.5 text-[13px]">
                    <LogOut className="h-3.5 w-3.5" />
                    Sign out
                  </button>
                </form>
              ) : null}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}
