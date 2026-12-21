import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import { getSignalChannelName, type UserRole, type WebRTCSignalMessage } from '@guardian/shared';

export function getIceServers(): RTCIceServer[] {
  const stunUrl = process.env.NEXT_PUBLIC_STUN_URL || 'stun:stun.l.google.com:19302';
  return [
    { urls: [stunUrl, 'stun:stun1.l.google.com:19302'] },
  ];
}

export async function fetchIceServers(): Promise<{
  iceServers: RTCIceServer[];
  hasTurn: boolean;
}> {
  try {
    const res = await fetch('/api/webrtc/ice', { cache: 'no-store' });
    if (res.ok) {
      const json = (await res.json()) as { iceServers?: RTCIceServer[]; hasTurn?: boolean };
      if (Array.isArray(json.iceServers) && json.iceServers.length > 0) {
        return {
          iceServers: json.iceServers,
          hasTurn: Boolean(json.hasTurn),
        };
      }
    }
  } catch {
    // Fall back to default STUN servers if endpoint is temporarily unreachable.
  }
  return { iceServers: getIceServers(), hasTurn: false };
}

export interface SignalingController {
  channel: RealtimeChannel;
  send: (msg: WebRTCSignalMessage) => Promise<void>;
  close: () => Promise<void>;
}

/**
 * Opens an authenticated Supabase Realtime Broadcast channel scoped to an
 * approved camera session so WebRTC offer/answer/ICE negotiation works
 * across completely different Wi-Fi and mobile carrier networks.
 */
export function createSessionSignaling(
  supabase: SupabaseClient,
  sessionId: string,
  selfUserId: string,
  onSignal: (message: WebRTCSignalMessage) => void
): SignalingController {
  const topic = getSignalChannelName(sessionId);
  const channel = supabase.channel(topic, {
    config: {
      broadcast: { self: false },
    },
  });

  channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
    const msg = payload as WebRTCSignalMessage | undefined;
    if (!msg || msg.sessionId !== sessionId || msg.senderId === selfUserId) {
      return;
    }
    onSignal(msg);
  });

  channel.subscribe();

  return {
    channel,
    async send(msg: WebRTCSignalMessage) {
      await channel.send({
        type: 'broadcast',
        event: 'signal',
        payload: msg,
      });
    },
    async close() {
      await supabase.removeChannel(channel);
    },
  };
}

export function makeControlSignal(
  sessionId: string,
  senderId: string,
  senderRole: UserRole,
  action: 'stop' | 'camera-flipped' | 'peer-ready' | 'track-ended',
  cameraFacing?: 'front' | 'rear'
): WebRTCSignalMessage {
  return {
    type: 'session-control',
    sessionId,
    senderId,
    senderRole,
    action,
    cameraFacing,
    sentAt: new Date().toISOString(),
  };
}
