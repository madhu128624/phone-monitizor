import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabase';

export interface MobileIceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export function getDefaultMobileIceServers(): MobileIceServer[] {
  const stun = process.env.EXPO_PUBLIC_STUN_URL || 'stun:stun.l.google.com:19302';
  return [{ urls: [stun, 'stun:stun1.l.google.com:19302'] }];
}

export async function fetchMobileIceServers(): Promise<MobileIceServer[]> {
  const appUrl = process.env.EXPO_PUBLIC_APP_URL;
  if (!appUrl) return getDefaultMobileIceServers();
  try {
    const headers: Record<string, string> = {};
    if (supabase) {
      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token) {
        headers.Authorization = `Bearer ${data.session.access_token}`;
      }
    }
    const res = await fetch(`${appUrl.replace(/\/$/, '')}/api/webrtc/ice`, { headers });
    if (res.ok) {
      const json = (await res.json()) as { iceServers?: MobileIceServer[] };
      if (Array.isArray(json.iceServers) && json.iceServers.length > 0) {
        return json.iceServers;
      }
    }
  } catch {
    // Graceful fallback to STUN servers when offline or endpoint is protected
  }
  return getDefaultMobileIceServers();
}

export interface MobileSignalPayload {
  type: 'offer' | 'answer' | 'ice-candidate' | 'session-control';
  sessionId: string;
  senderId: string;
  senderRole: 'parent' | 'child';
  sdp?: { type: 'offer' | 'answer'; sdp: string };
  candidate?: {
    candidate: string;
    sdpMid: string | null;
    sdpMLineIndex: number | null;
  };
  action?: 'stop' | 'camera-flipped' | 'peer-ready' | 'track-ended';
  cameraFacing?: 'front' | 'rear';
  sentAt: string;
}

export function createMobileSignalingChannel(
  sessionId: string,
  selfUserId: string,
  onMessage: (msg: MobileSignalPayload) => void
): {
  channel: RealtimeChannel | null;
  send: (msg: MobileSignalPayload) => Promise<void>;
  close: () => Promise<void>;
} {
  const client = supabase;
  if (!client) {
    return {
      channel: null,
      async send() {},
      async close() {},
    };
  }

  const channel = client.channel(`guardian:session:${sessionId}`, {
    config: { broadcast: { self: false } },
  });

  channel.on('broadcast', { event: 'signal' }, ({ payload }) => {
    const msg = payload as MobileSignalPayload | undefined;
    if (!msg || msg.sessionId !== sessionId || msg.senderId === selfUserId) return;
    onMessage(msg);
  });

  channel.subscribe();

  return {
    channel,
    async send(msg) {
      await channel.send({ type: 'broadcast', event: 'signal', payload: msg });
    },
    async close() {
      await client.removeChannel(channel);
    },
  };
}

/**
 * Checks whether native WebRTC (`react-native-webrtc`) is linked in the
 * compiled Expo Development Build. When linked, caller streams live camera
 * video to the parent dashboard over encrypted DTLS-SRTP using Supabase Realtime
 * signaling + STUN/TURN.
 */
export function hasNativeWebRtcModule(): boolean {
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('react-native-webrtc') as { RTCPeerConnection?: unknown } | undefined;
    return Boolean(mod?.RTCPeerConnection);
  } catch {
    return false;
  }
}
