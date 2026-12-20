import { useState } from 'react';
import { useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { getNativeScreenShareStatus } from '@/services/nativeScreenShare';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAppTheme } from '@/theme';

export default function DevicesTab() {
  const { colors } = useAppTheme();
  const [, requestCameraPermission] = useCameraPermissions();

  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState(Platform.OS === 'ios' ? 'iPhone' : 'Android Phone');
  const [pairedDeviceId, setPairedDeviceId] = useState<string | null>(null);
  const [permState, setPermState] = useState({
    location: 'undetermined' as 'undetermined' | 'granted' | 'denied',
    camera: 'undetermined' as 'undetermined' | 'granted' | 'denied',
    notifications: 'undetermined' as 'undetermined' | 'granted' | 'denied',
  });

  const screenStatus = getNativeScreenShareStatus();

  async function syncOsStatus(
    feature: 'location' | 'camera' | 'notifications',
    status: 'granted' | 'denied',
    isGranted: boolean
  ) {
    setPermState((prev) => ({ ...prev, [feature]: status }));
    if (supabase && pairedDeviceId) {
      await supabase.from('device_permissions').upsert(
        {
          device_id: pairedDeviceId,
          feature,
          is_granted: isGranted,
          grant_mode: isGranted
            ? feature === 'camera'
              ? 'session_only'
              : 'ongoing'
            : 'disabled',
          os_permission_status: status,
          granted_at: isGranted ? new Date().toISOString() : null,
          revoked_at: isGranted ? null : new Date().toISOString(),
        },
        { onConflict: 'device_id,feature' }
      );
    }
  }

  async function requestAllPhonePermissions() {
    // 1. Location (native OS prompt)
    const loc = await Location.requestForegroundPermissionsAsync();
    await syncOsStatus('location', loc.granted ? 'granted' : 'denied', loc.granted);

    // 2. Camera (native OS prompt — stays off until a session is explicitly approved)
    const cam = await requestCameraPermission();
    await syncOsStatus('camera', cam.granted ? 'granted' : 'denied', cam.granted);

    // 3. Notifications (alerts for incoming camera/screen/location requests)
    const token = await registerForPushNotificationsAsync();
    const notifGranted = Boolean(token);
    await syncOsStatus('notifications', notifGranted ? 'granted' : 'denied', notifGranted);
    if (supabase && pairedDeviceId && token) {
      await supabase.from('devices').update({ push_token: token }).eq('id', pairedDeviceId);
    }

    Alert.alert(
      'Permissions Updated',
      `Location: ${loc.granted ? 'Allowed' : 'Denied'}\nCamera: ${cam.granted ? 'Allowed (per-session consent)' : 'Denied'}\nAlerts: ${notifGranted ? 'Allowed' : 'Denied / Simulator'}\n\nScreen mirroring uses ${screenStatus.mechanism} and always shows the OS consent dialog when a session starts.`
    );
  }

  async function handleRedeem() {
    const clean = code.toUpperCase().replace(/[\s-]/g, '');
    if (clean.length !== 8) {
      Alert.alert('Invalid code', 'Enter the 8-character pairing code from the Parent Dashboard.');
      return;
    }
    if (!supabase) {
      Alert.alert(
        'Preview Mode',
        'Connect Supabase credentials in apps/mobile/.env to redeem pairing codes across devices.'
      );
      setPairedDeviceId('preview-device');
      return;
    }
    const { data, error } = await supabase.rpc('preview_pairing_code', {
      p_pairing_code: clean,
    });
    if (error || !data || data.length === 0) {
      Alert.alert('Code unavailable', error?.message ?? 'Code not found or expired.');
      return;
    }
    const invite = data[0];
    Alert.alert(
      'Approve Device Pairing?',
      `${invite.parent_name} (${invite.parent_email}) requests: ${invite.requested_permissions.join(', ')}\n\nAfter pairing, you will be guided through Location, Camera, Alerts, and Screen Mirroring permissions.`,
      [
        { text: 'Decline', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            const { data: device, error: redeemErr } = await supabase.rpc('redeem_pairing_code', {
              p_pairing_code: clean,
              p_device_name: deviceName.trim() || 'Mobile Device',
              p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
              p_granted_permissions: invite.requested_permissions,
            });
            if (redeemErr) {
              Alert.alert('Pairing failed', redeemErr.message);
            } else {
              setCode('');
              setPairedDeviceId((device as { id: string }).id);
              Alert.alert(
                'Paired!',
                'Tap "Allow Device Permissions" below to finish setting up Location, Camera, and Notifications.'
              );
            }
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Devices &amp; Pairing</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Review parent identity and requested permissions before approving any connection.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>Device name</Text>
          <TextInput
            value={deviceName}
            onChangeText={setDeviceName}
            placeholder="e.g. Maya Pixel 9"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />
          <Text style={[styles.label, { color: colors.textPrimary }]}>8-character pairing code</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            maxLength={9}
            placeholderTextColor={colors.textSecondary}
            style={[
              styles.input,
              { borderColor: colors.border, color: colors.textPrimary, fontWeight: '600' },
            ]}
          />
          <TouchableOpacity
            onPress={() => void handleRedeem()}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Review Invitation</Text>
          </TouchableOpacity>
        </View>

        {pairedDeviceId ? (
          <View
            style={[
              styles.card,
              { backgroundColor: colors.surface, borderColor: colors.accent },
            ]}
          >
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Post-Pairing Permission Setup
            </Text>
            <Text style={[styles.helper, { color: colors.textSecondary }]}>
              Grant Location, Camera, and Notification permissions transparently. Camera and screen mirroring ({screenStatus.mechanism}) always require explicit approval &amp; keep OS indicators visible during every live session.
            </Text>

            <View style={styles.statusList}>
              <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
                Location: {permState.location}
              </Text>
              <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
                Camera: {permState.camera}
              </Text>
              <Text style={{ color: colors.textPrimary, fontSize: 14 }}>
                Session Alerts: {permState.notifications}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                Screen Mirroring: {screenStatus.available ? 'Prompts per session' : 'Requires native build'}
              </Text>
            </View>

            <TouchableOpacity
              onPress={() => void requestAllPhonePermissions()}
              style={[styles.btn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.btnText}>Allow Device Permissions</Text>
            </TouchableOpacity>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, marginTop: -8 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 10 },
  cardTitle: { fontSize: 18, fontWeight: '700' },
  helper: { fontSize: 13.5, lineHeight: 19 },
  statusList: { gap: 4, paddingVertical: 4 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
