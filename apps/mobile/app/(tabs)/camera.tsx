import { useCallback, useEffect, useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import {
  fetchPairedDeviceForCurrentUser,
  upsertDevicePermission,
  type MobileMonitoringSession,
  type MobileSessionRequest,
} from '@/services/deviceSession';
import {
  createMobileSignalingChannel,
  hasNativeWebRtcModule,
} from '@/services/webrtc';
import { useAppTheme } from '@/theme';

export default function CameraTab() {
  const { colors } = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [pendingReqs, setPendingReqs] = useState<MobileSessionRequest[]>([]);
  const [activeSession, setActiveSession] = useState<MobileMonitoringSession | null>(null);

  const webRtcLinked = hasNativeWebRtcModule();

  const refreshSessions = useCallback(async () => {
    const info = await fetchPairedDeviceForCurrentUser();
    setDeviceId(info.device?.id ?? null);
    setUserId(info.userId);
    if (!supabase || !info.userId) return;

    const [{ data: reqData }, { data: sessData }] = await Promise.all([
      supabase
        .from('session_requests')
        .select('*')
        .eq('child_user_id', info.userId)
        .eq('session_type', 'camera')
        .eq('status', 'pending')
        .order('created_at', { ascending: false }),
      supabase
        .from('monitoring_sessions')
        .select('*')
        .eq('child_user_id', info.userId)
        .eq('session_type', 'camera')
        .in('status', ['approved', 'active'])
        .order('started_at', { ascending: false })
        .limit(1),
    ]);

    setPendingReqs((reqData ?? []) as MobileSessionRequest[]);
    const running = (sessData?.[0] as MobileMonitoringSession | undefined) ?? null;
    setActiveSession(running);
  }, []);

  useEffect(() => {
    void refreshSessions();
    const client = supabase;
    if (!client) return;

    const sub = client
      .channel('mobile-camera-sync')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'session_requests' }, () => {
        void refreshSessions();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'monitoring_sessions' }, () => {
        void refreshSessions();
      })
      .subscribe();

    return () => {
      void client.removeChannel(sub);
    };
  }, [refreshSessions]);

  async function respondToCameraRequest(req: MobileSessionRequest, decision: 'approve' | 'decline') {
    if (!supabase) return;

    if (decision === 'approve') {
      const res = permission?.granted ? permission : await requestPermission();
      if (!res.granted) {
        if (deviceId) await upsertDevicePermission(deviceId, 'camera', false, 'denied');
        Alert.alert('Camera denied', 'Native camera permission is required before approving.');
        return;
      }
      if (deviceId) await upsertDevicePermission(deviceId, 'camera', true, 'granted');
    }

    const { data, error } = await supabase.rpc('respond_session_request', {
      p_request_id: req.id,
      p_decision: decision,
    });
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }

    if (decision === 'approve' && data) {
      const created = data as MobileMonitoringSession;
      setActiveSession(created);
      setFacing(req.camera_facing === 'rear' ? 'back' : 'front');
      setActive(true);
    }
    await refreshSessions();
  }

  async function stopCameraSharing() {
    if (activeSession && userId) {
      const sig = createMobileSignalingChannel(activeSession.id, userId, () => {});
      await sig.send({
        type: 'session-control',
        sessionId: activeSession.id,
        senderId: userId,
        senderRole: 'child',
        action: 'stop',
        sentAt: new Date().toISOString(),
      });
      await sig.close();
      if (supabase) {
        await supabase.rpc('stop_monitoring_session', {
          p_session_id: activeSession.id,
          p_reason: 'Stopped by child on mobile device',
        });
      }
    }
    setActive(false);
    setActiveSession(null);
    await refreshSessions();
  }

  if (active && permission?.granted) {
    return (
      <View style={styles.full}>
        <CameraView style={StyleSheet.absoluteFill} facing={facing} />
        <SafeAreaView style={styles.overlay}>
          <View style={styles.banner}>
            <View style={styles.redDot} />
            <Text style={styles.bannerText}>
              Camera Session Active · {webRtcLinked ? 'WebRTC Live' : 'Local Native Preview'}
            </Text>
          </View>
          <View style={styles.controls}>
            <TouchableOpacity
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              style={[styles.ctrlBtn, { backgroundColor: 'rgba(28,28,33,0.85)' }]}
            >
              <Text style={styles.btnText}>Flip Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void stopCameraSharing()}
              style={[styles.ctrlBtn, { backgroundColor: '#FF3B30' }]}
            >
              <Text style={styles.btnText}>Stop Camera Sharing</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Camera Assistance</Text>

        {pendingReqs.map((req) => (
          <View
            key={req.id}
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.accent }]}
          >
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Parent Requested Camera Session
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Reason: &ldquo;{req.reason}&rdquo; ({req.requested_duration_minutes} min max)
            </Text>
            <View style={styles.controls}>
              <TouchableOpacity
                onPress={() => void respondToCameraRequest(req, 'decline')}
                style={[styles.ctrlBtn, { backgroundColor: colors.surfaceMuted }]}
              >
                <Text style={{ color: colors.textPrimary, fontWeight: '600' }}>Decline</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void respondToCameraRequest(req, 'approve')}
                style={[styles.ctrlBtn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.btnText}>Approve</Text>
              </TouchableOpacity>
            </View>
          </View>
        ))}

        {activeSession ? (
          <View
            style={[styles.card, { backgroundColor: colors.dangerSoft, borderColor: colors.danger }]}
          >
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Active Camera Session
            </Text>
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              Session started {new Date(activeSession.started_at).toLocaleTimeString()}. Tap below to view or stop.
            </Text>
            <TouchableOpacity
              onPress={async () => {
                const res = permission?.granted ? permission : await requestPermission();
                if (res.granted) setActive(true);
              }}
              style={[styles.btn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.btnText}>Open Camera View</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => void stopCameraSharing()}
              style={[styles.btn, { backgroundColor: colors.danger }]}
            >
              <Text style={styles.btnText}>Stop Camera Sharing</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Camera access uses native Android/iOS permissions and always keeps the OS camera privacy indicator visible. No hidden or background camera capture is ever enabled.
          </Text>
          <TouchableOpacity
            onPress={async () => {
              const res = permission?.granted ? permission : await requestPermission();
              if (deviceId) {
                await upsertDevicePermission(
                  deviceId,
                  'camera',
                  res.granted,
                  res.granted ? 'granted' : 'denied'
                );
              }
              if (res.granted) setActive(true);
            }}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Test Camera Preview</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  full: { flex: 1, backgroundColor: '#000' },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  cardTitle: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 14, lineHeight: 20 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 20 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(28,28,33,0.85)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  redDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#FF3B30' },
  bannerText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  controls: { flexDirection: 'row', gap: 12 },
  ctrlBtn: { flex: 1, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
});
