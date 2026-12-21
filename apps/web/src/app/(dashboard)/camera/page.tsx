'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Camera,
  CameraOff,
  Clock,
  ShieldCheck,
  Square,
  Video,
} from 'lucide-react';
import {
  SESSION_DURATION_OPTIONS,
  formatTimer,
  type CameraFacing,
} from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { createClient } from '@/lib/supabase/client';
import { createSessionSignaling, fetchIceServers, makeControlSignal } from '@/lib/webrtc';
import { EmptyState, SectionHeader, StatusBadge } from '@/components/ui';

export default function CameraPage() {
  const { devices, sessionRequests, sessions, requestSession, stopSession, profile, mode } =
    useAppData();

  const queryDeviceId = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(window.location.search).get('device') ?? '',
    () => ''
  );
  const [pickedId, setPickedId] = useState('');
  const selectedId = pickedId || queryDeviceId || devices[0]?.id || '';
  const setSelectedId = (id: string) => setPickedId(id);
  const [facing, setFacing] = useState<CameraFacing>('front');
  const [duration, setDuration] = useState<number>(10);
  const [reason, setReason] = useState('Quick video check-in to help with setup.');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [connState, setConnState] = useState<string>('idle');
  const [hasTurn, setHasTurn] = useState<boolean | null>(null);
  const [elapsed, setElapsed] = useState(0);

  // Explicit local browser preview (strictly user-clicked, never remote stealth)
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const sigRef = useRef<ReturnType<typeof createSessionSignaling> | null>(null);

  const activeCameraSession = sessions.find(
    (s) => s.session_type === 'camera' && (s.status === 'active' || s.status === 'approved')
  );
  const activeCameraSessionId = activeCameraSession?.id ?? null;
  const activeCameraStartedAt = activeCameraSession?.started_at ?? null;
  const displayConnState = activeCameraSessionId
    ? connState === 'idle'
      ? 'waiting-for-device'
      : connState
    : 'idle';
  const pendingCameraReq = sessionRequests.find(
    (r) => r.session_type === 'camera' && r.status === 'pending'
  );

  useEffect(() => {
    if (!activeCameraStartedAt) return;
    const tick = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(activeCameraStartedAt)) / 1000)));
    };
    const initTimer = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(id);
    };
  }, [activeCameraStartedAt]);

  // Attach WebRTC receiver when an approved camera session exists in Supabase mode
  const profileId = profile?.id ?? null;
  useEffect(() => {
    if (mode !== 'supabase' || !activeCameraSessionId || !profileId) return;
    const supabase = createClient();
    if (!supabase) return;

    let cancelled = false;
    let pc: RTCPeerConnection | null = null;
    let sig: ReturnType<typeof createSessionSignaling> | null = null;

    async function connectReceiver() {
      const ice = await fetchIceServers();
      if (cancelled || !supabase || !activeCameraSessionId || !profileId) return;
      setHasTurn(ice.hasTurn);

      const peer = new RTCPeerConnection({ iceServers: ice.iceServers });
      pc = peer;
      pcRef.current = peer;

      peer.ontrack = (event) => {
        const remote = event.streams[0];
        if (remote && videoRef.current) {
          videoRef.current.srcObject = remote;
          setConnState('connected');
        }
      };

      peer.onconnectionstatechange = () => {
        if (!cancelled) setConnState(peer.connectionState);
      };

      const signaling = createSessionSignaling(
        supabase,
        activeCameraSessionId,
        profileId,
        async (msg) => {
          if (msg.type === 'offer') {
            await peer.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            const answer = await peer.createAnswer();
            await peer.setLocalDescription(answer);
            if (answer.sdp) {
              await signaling.send({
                type: 'answer',
                sessionId: activeCameraSessionId,
                senderId: profileId,
                senderRole: 'parent',
                sdp: { type: 'answer', sdp: answer.sdp },
                sentAt: new Date().toISOString(),
              });
            }
          } else if (msg.type === 'ice-candidate') {
            await peer.addIceCandidate(new RTCIceCandidate(msg.candidate));
          } else if (
            msg.type === 'session-control' &&
            (msg.action === 'stop' || msg.action === 'track-ended')
          ) {
            setConnState('stopped');
            if (videoRef.current) videoRef.current.srcObject = null;
          }
        }
      );
      sig = signaling;
      sigRef.current = signaling;

      peer.onicecandidate = (event) => {
        if (event.candidate) {
          void signaling.send({
            type: 'ice-candidate',
            sessionId: activeCameraSessionId,
            senderId: profileId,
            senderRole: 'parent',
            candidate: event.candidate.toJSON() as {
              candidate: string;
              sdpMid: string | null;
              sdpMLineIndex: number | null;
            },
            sentAt: new Date().toISOString(),
          });
        }
      };

      void signaling.send(
        makeControlSignal(activeCameraSessionId, profileId, 'parent', 'peer-ready')
      );
    }

    void connectReceiver();

    return () => {
      cancelled = true;
      pc?.close();
      pcRef.current = null;
      if (sig) void sig.close();
      sigRef.current = null;
    };
  }, [mode, activeCameraSessionId, profileId]);

  useEffect(() => {
    return () => {
      localStream?.getTracks().forEach((t) => t.stop());
    };
  }, [localStream]);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!selectedId) return;
    try {
      setSending(true);
      await requestSession({
        deviceId: selectedId,
        sessionType: 'camera',
        reason,
        durationMinutes: duration,
        cameraFacing: facing,
      });
      setFeedback('Request sent. Waiting for the device owner to approve.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send camera request.');
    } finally {
      setSending(false);
    }
  }

  async function startLocalPreview() {
    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing === 'rear' ? 'environment' : 'user' },
        audio: false,
      });
      setLocalStream(stream);
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      setFeedback(
        `Browser camera permission denied or unavailable: ${err instanceof Error ? err.message : 'Error'}`
      );
    }
  }

  function stopLocalPreview() {
    localStream?.getTracks().forEach((t) => t.stop());
    setLocalStream(null);
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  async function handleEndSession() {
    if (!activeCameraSession) return;
    if (profile && sigRef.current) {
      await sigRef.current.send(
        makeControlSignal(activeCameraSession.id, profile.id, 'parent', 'stop')
      );
    }
    await stopSession(activeCameraSession.id, 'Ended by parent');
    stopLocalPreview();
    setConnState('idle');
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Camera Assistance"
        description="Request one-time live camera viewing with explicit approval and visible OS indicators."
      />

      {devices.length === 0 ? (
        <EmptyState
          icon={<Camera className="h-6 w-6" />}
          title="No connected devices"
          description="Pair a device before requesting a camera assistance session."
          action={
            <Link href="/devices?add=1" className="g-btn-primary">
              Add Device
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          {/* Preview surface */}
          <div className="g-card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <StatusBadge
                  tone={activeCameraSession || localStream ? 'danger' : pendingCameraReq ? 'warning' : 'neutral'}
                  dot={Boolean(activeCameraSession || localStream)}
                >
                  {localStream
                    ? 'Local browser preview active'
                    : activeCameraSession
                    ? `Session active · ${displayConnState}`
                    : pendingCameraReq
                    ? 'Waiting for owner approval'
                    : 'No active camera stream'}
                </StatusBadge>
              </div>
              {activeCameraSession ? (
                <div className="flex items-center gap-1.5 font-mono text-[13px] text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5" />
                  {formatTimer(elapsed)}
                </div>
              ) : null}
            </div>

            <div className="relative flex aspect-video w-full items-center justify-center bg-[#141418]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted={Boolean(localStream)}
                className={`h-full w-full object-cover ${
                  localStream || connState === 'connected' ? 'block' : 'hidden'
                }`}
              />
              {!localStream && connState !== 'connected' ? (
                <div className="px-6 text-center text-[#98989F]">
                  <CameraOff className="mx-auto h-10 w-10 opacity-60" />
                  <p className="mt-3 text-[15px] font-medium text-[#F5F5F7]">
                    {activeCameraSession
                      ? 'Approved! Waiting for the remote device to stream video via WebRTC.'
                      : 'Camera stream is off'}
                  </p>
                  <p className="mx-auto mt-1 max-w-sm text-[13px]">
                    No simulated footage is shown. Video only starts after the device owner approves the session and grants the native OS camera prompt.
                  </p>
                </div>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-4">
              <div className="flex flex-wrap items-center gap-2">
                {!localStream ? (
                  <button
                    type="button"
                    onClick={() => void startLocalPreview()}
                    className="g-btn-secondary py-1.5 px-3.5 text-[13px]"
                  >
                    <Video className="h-3.5 w-3.5" />
                    Test my browser camera
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLocalPreview}
                    className="g-btn-danger py-1.5 px-3.5 text-[13px]"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop local preview
                  </button>
                )}
              </div>

              {activeCameraSession ? (
                <button type="button" onClick={() => void handleEndSession()} className="g-btn-danger">
                  <Square className="h-3.5 w-3.5 fill-current" />
                  End Session
                </button>
              ) : null}
            </div>
          </div>

          {/* Request Controls */}
          <form onSubmit={handleRequest} className="g-card p-6 space-y-4 h-fit">
            <h2 className="text-[17px] font-semibold">Request Camera Session</h2>

            <div>
              <label htmlFor="cam-device" className="mb-1.5 block text-[13px] font-medium">
                Device
              </label>
              <select
                id="cam-device"
                className="g-input text-[14px]"
                value={selectedId}
                onChange={(e) => setSelectedId(e.target.value)}
              >
                {devices.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.platform})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-[13px] font-medium">Preferred camera</span>
              <div className="grid grid-cols-2 gap-2">
                {(['front', 'rear'] as CameraFacing[]).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFacing(opt)}
                    className={`rounded-xl border py-2 text-[13.5px] font-medium capitalize transition-colors cursor-pointer ${
                      facing === opt
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text-secondary)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="cam-dur" className="mb-1.5 block text-[13px] font-medium">
                Maximum duration
              </label>
              <select
                id="cam-dur"
                className="g-input text-[14px]"
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value))}
              >
                {SESSION_DURATION_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m} minutes
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="cam-reason" className="mb-1.5 block text-[13px] font-medium">
                Reason shown to device owner
              </label>
              <textarea
                id="cam-reason"
                rows={3}
                className="g-input resize-none text-[13.5px]"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={sending} className="g-btn-primary w-full">
              <Camera className="h-4 w-4" />
              {sending ? 'Sending request…' : 'Send Approval Request'}
            </button>

            {feedback ? (
              <p className="text-[12.5px] text-[var(--text-secondary)]">{feedback}</p>
            ) : null}

            <div className="rounded-xl bg-[var(--surface-muted)] p-3 text-[12px] text-[var(--text-secondary)]">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[var(--success)]" />
              Encrypted peer-to-peer WebRTC ({hasTurn ? 'STUN + TURN relay' : 'STUN'} across different networks). Native camera LED/indicator stays visible.
              {pendingCameraReq ? (
                <div className="mt-2">
                  Review this pending request in{' '}
                  <Link href="/child" className="font-medium text-[var(--accent)] hover:underline">
                    Child Device View
                  </Link>
                  .
                </div>
              ) : null}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
