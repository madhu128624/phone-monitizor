'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import {
  Clock,
  Maximize2,
  MonitorUp,
  ShieldCheck,
  Smartphone,
  Square,
} from 'lucide-react';
import { SESSION_DURATION_OPTIONS, formatTimer } from '@guardian/shared';
import { useAppData } from '@/components/app-data-provider';
import { createClient } from '@/lib/supabase/client';
import { createSessionSignaling, getIceServers, makeControlSignal } from '@/lib/webrtc';
import { EmptyState, SectionHeader, StatusBadge } from '@/components/ui';

export default function ScreenSharingPage() {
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
  const [duration, setDuration] = useState<number>(15);
  const [reason, setReason] = useState('Helping troubleshoot an app setting.');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [connState, setConnState] = useState('idle');
  const [elapsed, setElapsed] = useState(0);
  const [localScreen, setLocalScreen] = useState<MediaStream | null>(null);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const sigRef = useRef<ReturnType<typeof createSessionSignaling> | null>(null);

  const activeScreenSession = sessions.find(
    (s) => s.session_type === 'screen_share' && (s.status === 'active' || s.status === 'approved')
  );
  const activeScreenSessionId = activeScreenSession?.id ?? null;
  const activeScreenStartedAt = activeScreenSession?.started_at ?? null;
  const displayConnState = activeScreenSessionId
    ? connState === 'idle'
      ? 'waiting-for-device'
      : connState
    : 'idle';
  const pendingScreenReq = sessionRequests.find(
    (r) => r.session_type === 'screen_share' && r.status === 'pending'
  );

  useEffect(() => {
    if (!activeScreenStartedAt) return;
    const tick = () => {
      setElapsed(Math.max(0, Math.floor((Date.now() - Date.parse(activeScreenStartedAt)) / 1000)));
    };
    const initTimer = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(initTimer);
      clearInterval(id);
    };
  }, [activeScreenStartedAt]);

  const profileId = profile?.id ?? null;
  useEffect(() => {
    if (mode !== 'supabase' || !activeScreenSessionId || !profileId) return;
    const supabase = createClient();
    if (!supabase) return;

    const pc = new RTCPeerConnection({ iceServers: getIceServers() });

    pc.ontrack = (event) => {
      const stream = event.streams[0];
      if (stream && videoRef.current) {
        videoRef.current.srcObject = stream;
        setConnState('connected');
      }
    };

    pc.onconnectionstatechange = () => setConnState(pc.connectionState);

    const sig = createSessionSignaling(supabase, activeScreenSessionId, profileId, async (msg) => {
      if (msg.type === 'offer') {
        await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (answer.sdp) {
          await sig.send({
            type: 'answer',
            sessionId: activeScreenSessionId,
            senderId: profileId,
            senderRole: 'parent',
            sdp: { type: 'answer', sdp: answer.sdp },
            sentAt: new Date().toISOString(),
          });
        }
      } else if (msg.type === 'ice-candidate') {
        await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
      } else if (msg.type === 'session-control' && (msg.action === 'stop' || msg.action === 'track-ended')) {
        setConnState('stopped');
        if (videoRef.current) videoRef.current.srcObject = null;
      }
    });
    sigRef.current = sig;

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        void sig.send({
          type: 'ice-candidate',
          sessionId: activeScreenSessionId,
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

    void sig.send(makeControlSignal(activeScreenSessionId, profileId, 'parent', 'peer-ready'));

    return () => {
      pc.close();
      void sig.close();
      sigRef.current = null;
    };
  }, [mode, activeScreenSessionId, profileId]);

  useEffect(() => {
    return () => {
      localScreen?.getTracks().forEach((t) => t.stop());
    };
  }, [localScreen]);

  async function handleRequest(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!selectedId) return;
    try {
      setSending(true);
      await requestSession({
        deviceId: selectedId,
        sessionType: 'screen_share',
        reason,
        durationMinutes: duration,
      });
      setFeedback('Request sent. The device owner must approve and confirm the OS screen prompt.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send screen request.');
    } finally {
      setSending(false);
    }
  }

  async function startLocalScreenTest() {
    setFeedback(null);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setLocalScreen(null);
        if (videoRef.current) videoRef.current.srcObject = null;
      });
      setLocalScreen(stream);
      if (videoRef.current) videoRef.current.srcObject = stream;
    } catch (err) {
      setFeedback(
        `Screen capture cancelled or unavailable: ${err instanceof Error ? err.message : 'Error'}`
      );
    }
  }

  function stopLocalScreenTest() {
    localScreen?.getTracks().forEach((t) => t.stop());
    setLocalScreen(null);
    if (videoRef.current) videoRef.current.srcObject = null;
  }

  async function handleFullscreen() {
    if (!stageRef.current) return;
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await stageRef.current.requestFullscreen();
    }
  }

  async function handleEndSession() {
    if (!activeScreenSession) return;
    if (profile && sigRef.current) {
      await sigRef.current.send(
        makeControlSignal(activeScreenSession.id, profile.id, 'parent', 'stop')
      );
    }
    await stopSession(activeScreenSession.id, 'Ended by parent');
    stopLocalScreenTest();
    setConnState('idle');
  }

  return (
    <div className="space-y-6">
      <SectionHeader
        title="Screen Sharing"
        description="Remote screen assistance powered by WebRTC, Android MediaProjection, iOS ReplayKit, and desktop capture."
      />

      {devices.length === 0 ? (
        <EmptyState
          icon={<MonitorUp className="h-6 w-6" />}
          title="No connected devices"
          description="Pair a device to request an authorized screen-sharing session."
          action={
            <Link href="/devices?add=1" className="g-btn-primary">
              Add Device
            </Link>
          }
        />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            <div ref={stageRef} className="g-card overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] px-5 py-3.5">
                <StatusBadge
                  tone={activeScreenSession || localScreen ? 'danger' : pendingScreenReq ? 'warning' : 'neutral'}
                  dot={Boolean(activeScreenSession || localScreen)}
                >
                  {localScreen
                    ? 'Local display capture active'
                    : activeScreenSession
                    ? `Session active · ${displayConnState}`
                    : pendingScreenReq
                    ? 'Waiting for owner consent'
                    : 'No active screen stream'}
                </StatusBadge>
                <div className="flex items-center gap-3">
                  {activeScreenSession ? (
                    <span className="flex items-center gap-1.5 font-mono text-[13px] text-[var(--text-secondary)]">
                      <Clock className="h-3.5 w-3.5" />
                      {formatTimer(elapsed)}
                    </span>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void handleFullscreen()}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:bg-[var(--surface-muted)] cursor-pointer"
                    aria-label="Toggle full screen"
                    title="Full screen"
                  >
                    <Maximize2 className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="flex aspect-video w-full items-center justify-center bg-[#141418]">
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  className={`h-full w-full object-contain ${
                    localScreen || connState === 'connected' ? 'block' : 'hidden'
                  }`}
                />
                {!localScreen && connState !== 'connected' ? (
                  <div className="px-6 text-center text-[#98989F]">
                    <MonitorUp className="mx-auto h-10 w-10 opacity-60" />
                    <p className="mt-3 text-[15px] font-medium text-[#F5F5F7]">
                      Waiting for OS-authorized screen capture
                    </p>
                    <p className="mx-auto mt-1 max-w-md text-[13px]">
                      Screen video streams only after the device owner approves the request and confirms Android MediaProjection, iOS ReplayKit, or desktop browser screen picker.
                    </p>
                  </div>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-4">
                {!localScreen ? (
                  <button
                    type="button"
                    onClick={() => void startLocalScreenTest()}
                    className="g-btn-secondary py-1.5 px-3.5 text-[13px]"
                  >
                    <MonitorUp className="h-3.5 w-3.5" />
                    Test desktop screen picker
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopLocalScreenTest}
                    className="g-btn-danger py-1.5 px-3.5 text-[13px]"
                  >
                    <Square className="h-3 w-3 fill-current" />
                    Stop screen capture
                  </button>
                )}

                {activeScreenSession ? (
                  <button type="button" onClick={() => void handleEndSession()} className="g-btn-danger">
                    <Square className="h-3.5 w-3.5 fill-current" />
                    End Session
                  </button>
                ) : null}
              </div>
            </div>

            {/* Native platform notes */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="g-card p-4">
                <div className="flex items-center gap-2 text-[14px] font-semibold">
                  <Smartphone className="h-4 w-4 text-[var(--accent)]" />
                  Android MediaProjection
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  Implemented inside the Expo Dev Build (`apps/mobile`) with a foreground service notification (`FOREGROUND_SERVICE_MEDIA_PROJECTION`) and visible system consent dialog.
                </p>
              </div>
              <div className="g-card p-4">
                <div className="flex items-center gap-2 text-[14px] font-semibold">
                  <Smartphone className="h-4 w-4 text-[var(--accent)]" />
                  iOS ReplayKit Extension
                </div>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
                  Uses Apple&apos;s Broadcast Upload Extension architecture and App Groups with the red OS recording status bar always visible.
                </p>
              </div>
            </div>
          </div>

          {/* Request panel */}
          <form onSubmit={handleRequest} className="g-card p-6 space-y-4 h-fit">
            <h2 className="text-[17px] font-semibold">Request Screen Assistance</h2>

            <div>
              <label htmlFor="scr-device" className="mb-1.5 block text-[13px] font-medium">
                Device
              </label>
              <select
                id="scr-device"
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
              <label htmlFor="scr-dur" className="mb-1.5 block text-[13px] font-medium">
                Maximum duration
              </label>
              <select
                id="scr-dur"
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
              <label htmlFor="scr-reason" className="mb-1.5 block text-[13px] font-medium">
                Reason shown to device owner
              </label>
              <textarea
                id="scr-reason"
                rows={3}
                className="g-input resize-none text-[13.5px]"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <button type="submit" disabled={sending} className="g-btn-primary w-full">
              <MonitorUp className="h-4 w-4" />
              {sending ? 'Sending request…' : 'Send Screen Request'}
            </button>

            {feedback ? (
              <p className="text-[12.5px] text-[var(--text-secondary)]">{feedback}</p>
            ) : null}

            <div className="rounded-xl bg-[var(--surface-muted)] p-3 text-[12px] text-[var(--text-secondary)]">
              <ShieldCheck className="mr-1 inline h-3.5 w-3.5 text-[var(--success)]" />
              System recording indicators remain active for the entire session.
              {pendingScreenReq ? (
                <div className="mt-2">
                  Open{' '}
                  <Link href="/child" className="font-medium text-[var(--accent)] hover:underline">
                    Child Device View
                  </Link>{' '}
                  to approve or decline.
                </div>
              ) : null}
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
