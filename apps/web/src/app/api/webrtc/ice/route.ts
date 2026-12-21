import { NextResponse, type NextRequest } from 'next/server';
import { createClient as createSupabaseAdminFreeClient } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/server';
import { getSupabasePublicConfig } from '@/lib/supabase/config';

export interface IceConfigResponse {
  iceServers: RTCIceServer[];
  hasTurn: boolean;
}

export async function GET(request: NextRequest) {
  const { url, publishableKey, isConfigured } = getSupabasePublicConfig();

  if (isConfigured) {
    let authenticated = false;

    // 1. Mobile / API clients passing Supabase JWT Bearer token
    const authHeader = request.headers.get('authorization');
    if (authHeader?.toLowerCase().startsWith('bearer ')) {
      const token = authHeader.slice(7).trim();
      if (token) {
        const tokenClient = createSupabaseAdminFreeClient(url, publishableKey);
        const { data } = await tokenClient.auth.getUser(token);
        authenticated = Boolean(data.user?.id);
      }
    }

    // 2. Web SSR cookie session
    if (!authenticated) {
      const supabase = await createClient();
      if (supabase) {
        const { data } = await supabase.auth.getClaims();
        authenticated = Boolean(data?.claims?.sub);
      }
    }

    if (!authenticated) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
  }

  const stunUrl = process.env.NEXT_PUBLIC_STUN_URL || 'stun:stun.l.google.com:19302';
  const iceServers: RTCIceServer[] = [
    { urls: [stunUrl, 'stun:stun1.l.google.com:19302'] },
  ];

  // Server-only TURN config (supports comma-separated TURN/TURNS URLs across carrier NATs)
  const turnRaw = process.env.TURN_SERVER_URL?.trim();
  const turnUsername = process.env.TURN_SERVER_USERNAME?.trim();
  const turnCredential = process.env.TURN_SERVER_CREDENTIAL?.trim();

  let hasTurn = false;
  if (turnRaw && turnUsername && turnCredential) {
    const urls = turnRaw
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);
    if (urls.length > 0) {
      iceServers.push({
        urls,
        username: turnUsername,
        credential: turnCredential,
      });
      hasTurn = true;
    }
  }

  return NextResponse.json<IceConfigResponse>(
    { iceServers, hasTurn },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
