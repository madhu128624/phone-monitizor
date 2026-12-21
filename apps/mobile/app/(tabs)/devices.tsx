import { useCallback, useEffect, useState } from 'react';
import { useCameraPermissions } from 'expo-camera';
import * as Location from 'expo-location';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import {
  disconnectPairedDevice,
  fetchPairedDeviceForCurrentUser,
  upsertDevicePermission,
  type MobileDeviceRecord,
  type MobilePermissionFeature,
  type MobilePermissionRecord,
} from '@/services/deviceSession';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAppTheme } from '@/theme';

export default function DevicesTab() {
  const { colors } = useAppTheme();
  const [, requestCameraPermission] = useCameraPermissions();

  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState(Platform.OS === 'ios' ? 'iPhone' : 'Android Phone');
  const [device, setDevice] = useState<MobileDeviceRecord | null>(null);
  const [permissions, setPermissions] = useState<MobilePermissionRecord[]>([]);
  const [parentLabel, setParentLabel] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const loadPairedState = useCallback(async () => {
    const res = await fetchPairedDeviceForCurrentUser();
    setDevice(res.device);
    setPermissions(res.permissions);
    setParentLabel(res.parentName ?? res.parentEmail);
  }, []);

  useEffect(() => {
    void loadPairedState();
  }, [loadPairedState]);

  function getPerm(feature: MobilePermissionFeature): MobilePermissionRecord | undefined {
    return permissions.find((p) => p.feature === feature);
  }

  async function requestAllPhonePermissions(targetDeviceId: string) {
    // 1. Location (native OS prompt)
    const loc = await Location.requestForegroundPermissionsAsync();
    await upsertDevicePermission(
      targetDeviceId,
      'location',
      loc.granted,
      loc.granted ? 'granted' : 'denied'
    );

    // 2. Camera (native OS prompt — stays off until a camera session starts)
    const cam = await requestCameraPermission();
    await upsertDevicePermission(
      targetDeviceId,
      'camera',
      cam.granted,
      cam.granted ? 'granted' : 'denied'
    );

    // 3. Notifications (alerts for incoming camera requests)
    const token = await registerForPushNotificationsAsync();
    const notifGranted = Boolean(token);
    await upsertDevicePermission(
      targetDeviceId,
      'notifications',
      notifGranted,
      notifGranted ? 'granted' : 'denied'
    );
    if (supabase && token && targetDeviceId !== 'preview-device') {
      await supabase.from('devices').update({ push_token: token }).eq('id', targetDeviceId);
    }

    await loadPairedState();
    setShowOnboarding(false);

    Alert.alert(
      'Permission Onboarding Complete',
      `Location: ${loc.granted ? 'Allowed' : 'Denied'}\nCamera: ${cam.granted ? 'Allowed (visible indicator)' : 'Denied'}\nAlerts: ${notifGranted ? 'Allowed' : 'Denied / Simulator'}`
    );
  }

  async function togglePermission(feature: MobilePermissionFeature, next: boolean) {
    if (!device) return;
    await upsertDevicePermission(
      device.id,
      feature,
      next,
      next ? 'granted' : 'undetermined'
    );
    await loadPairedState();
  }

  async function handleDisconnect() {
    if (!device) return;
    Alert.alert(
      'Disconnect Parent Access?',
      'This immediately ends any active camera or location sharing and removes parent access until paired again.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Disconnect',
          style: 'destructive',
          onPress: async () => {
            await disconnectPairedDevice(device.id);
            setDevice(null);
            setPermissions([]);
            setShowOnboarding(false);
          },
        },
      ]
    );
  }

  async function handleRedeem() {
    const clean = code.toUpperCase().replace(/[\s-]/g, '');
    if (clean.length !== 8) {
      Alert.alert('Invalid code', 'Enter the 8-character pairing code from the Parent Dashboard.');
      return;
    }
    const client = supabase;
    if (!client) {
      Alert.alert(
        'Preview Mode',
        'Connect Supabase credentials in apps/mobile/.env to redeem pairing codes across devices.'
      );
      setDevice({
        id: 'preview-device',
        owner_id: 'preview-user',
        parent_id: 'preview-parent',
        name: deviceName.trim() || 'Mobile Device',
        platform: Platform.OS === 'ios' ? 'ios' : 'android',
        location_sharing_mode: 'off',
        location_sharing_expires_at: null,
        disconnected_at: null,
        last_active_at: new Date().toISOString(),
      });
      setShowOnboarding(true);
      return;
    }
    const { data, error } = await client.rpc('preview_pairing_code', {
      p_pairing_code: clean,
    });
    if (error || !data || data.length === 0) {
      Alert.alert('Code unavailable', error?.message ?? 'Code not found or expired.');
      return;
    }
    const invite = data[0];
    const filteredScopes = (invite.requested_permissions as string[]).filter(
      (s) => s === 'location' || s === 'camera' || s === 'notifications'
    );

    Alert.alert(
      'Approve Device Pairing?',
      `${invite.parent_name} (${invite.parent_email}) requests: ${filteredScopes.join(', ')}\n\nPairing connects once and stays active until you disconnect.`,
      [
        { text: 'Decline', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            const { data: createdDev, error: redeemErr } = await client.rpc('redeem_pairing_code', {
              p_pairing_code: clean,
              p_device_name: deviceName.trim() || 'Mobile Device',
              p_platform: Platform.OS === 'ios' ? 'ios' : 'android',
              p_granted_permissions: filteredScopes,
            });
            if (redeemErr) {
              Alert.alert('Pairing failed', redeemErr.message);
            } else {
              setCode('');
              setDevice(createdDev as MobileDeviceRecord);
              setShowOnboarding(true);
              await loadPairedState();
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
          Pair once with a parent account and manage camera &amp; location permissions transparently.
        </Text>

        {!device ? (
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
        ) : (
          <>
            <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                Connected: {device.name}
              </Text>
              <Text style={[styles.helper, { color: colors.textSecondary }]}>
                Parent: {parentLabel ?? 'Paired Parent'} · Persists across restarts until disconnected.
              </Text>

              {(
                [
                  {
                    feature: 'location' as MobilePermissionFeature,
                    label: 'Location Sharing',
                    desc: 'Allow authorized location updates.',
                  },
                  {
                    feature: 'camera' as MobilePermissionFeature,
                    label: 'Camera Assistance',
                    desc: 'Allow camera sessions with visible OS indicator.',
                  },
                  {
                    feature: 'notifications' as MobilePermissionFeature,
                    label: 'Session Alerts',
                    desc: 'Notify when parent requests camera help.',
                  },
                ]
              ).map(({ feature, label, desc }) => {
                const perm = getPerm(feature);
                return (
                  <View key={feature} style={[styles.permRow, { borderTopColor: colors.border }]}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '600' }}>
                        {label}
                      </Text>
                      <Text style={{ color: colors.textSecondary, fontSize: 12.5 }}>{desc}</Text>
                    </View>
                    <Switch
                      value={perm?.is_granted ?? false}
                      onValueChange={(next) => void togglePermission(feature, next)}
                    />
                  </View>
                );
              })}

              <TouchableOpacity
                onPress={() => setShowOnboarding(true)}
                style={[styles.secondaryBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.accent, fontWeight: '600' }}>
                  Run Permission Onboarding
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => void handleDisconnect()}
                style={[styles.btn, { backgroundColor: colors.danger }]}
              >
                <Text style={styles.btnText}>Disconnect Parent Access</Text>
              </TouchableOpacity>
            </View>

            {showOnboarding ? (
              <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.accent }]}>
                <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                  Permission Onboarding
                </Text>
                <Text style={[styles.helper, { color: colors.textSecondary }]}>
                  Grant native Location, Camera, and Notification permissions. Android &amp; iOS privacy indicators always remain visible whenever active.
                </Text>
                <TouchableOpacity
                  onPress={() => void requestAllPhonePermissions(device.id)}
                  style={[styles.btn, { backgroundColor: colors.accent }]}
                >
                  <Text style={styles.btnText}>Grant OS Permissions</Text>
                </TouchableOpacity>
              </View>
            ) : null}
          </>
        )}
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
  permRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderTopWidth: 1,
    paddingTop: 12,
  },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  secondaryBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 6,
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
