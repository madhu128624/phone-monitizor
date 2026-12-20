// Supabase Edge Function: send-push-notification
// Dispatches Expo Push Notifications for pairing requests, session approvals,
// camera/screen requests, session ends, and permission revocations.
// Deploy with: supabase functions deploy send-push-notification

import { createClient } from 'jsr:@supabase/supabase-js@2';

interface NotificationPayload {
  recipientUserId: string;
  title: string;
  body: string;
  category:
    | 'pairing_requests'
    | 'pairing_approvals'
    | 'camera_requests'
    | 'screen_share_requests'
    | 'session_ended'
    | 'permission_revoked';
  data?: Record<string, unknown>;
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Missing Authorization header' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const publishableKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';

  const callerClient = createClient(supabaseUrl, publishableKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userErr } = await callerClient.auth.getUser();
  if (userErr || !userData.user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const payload = (await req.json()) as NotificationPayload;
  const allowedCategories = new Set([
    'pairing_requests',
    'pairing_approvals',
    'camera_requests',
    'screen_share_requests',
    'session_ended',
    'permission_revoked',
  ]);
  if (
    !payload.recipientUserId ||
    !payload.title ||
    !payload.body ||
    !allowedCategories.has(payload.category)
  ) {
    return new Response(JSON.stringify({ error: 'Invalid payload' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const adminClient = createClient(supabaseUrl, serviceKey);

  // Verify caller is connected to recipient (or notifying themselves)
  if (payload.recipientUserId !== userData.user.id) {
    const [{ data: asParent }, { data: asChild }] = await Promise.all([
      adminClient
        .from('devices')
        .select('id')
        .is('disconnected_at', null)
        .eq('parent_id', userData.user.id)
        .eq('owner_id', payload.recipientUserId)
        .limit(1),
      adminClient
        .from('devices')
        .select('id')
        .is('disconnected_at', null)
        .eq('owner_id', userData.user.id)
        .eq('parent_id', payload.recipientUserId)
        .limit(1),
    ]);

    if ((!asParent || asParent.length === 0) && (!asChild || asChild.length === 0)) {
      return new Response(JSON.stringify({ error: 'Recipient not paired with caller' }), {
        status: 403,
        headers: { 'Content-Type': 'application/json' },
      });
    }
  }

  const { data: prefs } = await adminClient
    .from('notification_preferences')
    .select(`push_enabled, ${payload.category}`)
    .eq('user_id', payload.recipientUserId)
    .maybeSingle();

  if (prefs && (prefs.push_enabled === false || prefs[payload.category] === false)) {
    return new Response(JSON.stringify({ skipped: true, reason: 'Preference disabled' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const { data: devices } = await adminClient
    .from('devices')
    .select('push_token')
    .eq('owner_id', payload.recipientUserId)
    .not('push_token', 'is', null);

  const tokens = (devices ?? [])
    .map((d) => d.push_token as string)
    .filter((t) => t.startsWith('ExponentPushToken['));

  if (tokens.length === 0) {
    return new Response(JSON.stringify({ sent: 0, reason: 'No registered push tokens' }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const messages = tokens.map((to) => ({
    to,
    sound: 'default',
    title: payload.title,
    body: payload.body,
    data: { ...payload.data, category: payload.category },
  }));

  const expoRes = await fetch('https://exp.host/--/api/v2/push/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(messages),
  });

  const expoJson = await expoRes.json();
  return new Response(JSON.stringify({ sent: tokens.length, expo: expoJson }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
});
