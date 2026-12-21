import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MapPin } from 'lucide-react-native';
import {
  fetchPairedDeviceForCurrentUser,
  insertDeviceLocationUpdate,
  syncDeviceLocationState,
  upsertDevicePermission,
} from '@/services/deviceSession';
import { useAppTheme } from '@/theme';

export default function LocationTab() {
  const { colors } = useAppTheme();
  const [sharing, setSharing] = useState(false);
  const [modeLabel, setModeLabel] = useState<'one_time' | 'ongoing' | 'off'>('off');
  const [coords, setCoords] = useState<{
    lat: number;
    lng: number;
    acc: number | null;
    updatedAt: string;
  } | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [userId, setUserId] = useState<string | null>(null);

  const watchRef = useRef<Location.LocationSubscription | null>(null);
  const lastSyncRef = useRef<number>(0);

  const loadState = useCallback(async () => {
    const res = await fetchPairedDeviceForCurrentUser();
    setUserId(res.userId);
    setDeviceId(res.device?.id ?? null);
    if (res.device && res.device.location_sharing_mode !== 'off') {
      setSharing(true);
      setModeLabel(res.device.location_sharing_mode === 'ongoing' ? 'ongoing' : 'one_time');
    }
  }, []);

  useEffect(() => {
    void loadState();
    return () => {
      watchRef.current?.remove();
    };
  }, [loadState]);

  async function publishCoordinate(
    lat: number,
    lng: number,
    acc: number | null,
    mode: 'one_time' | 'ongoing'
  ) {
    const nowIso = new Date().toISOString();
    setCoords({ lat, lng, acc, updatedAt: nowIso });
    if (deviceId && userId) {
      await syncDeviceLocationState(deviceId, mode);
      await insertDeviceLocationUpdate({
        deviceId,
        userId,
        latitude: lat,
        longitude: lng,
        accuracyMeters: acc,
        sharingMode: mode,
      });
    }
  }

  async function startSharing(mode: 'one_time' | 'ongoing') {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      if (deviceId) await upsertDevicePermission(deviceId, 'location', false, 'denied');
      Alert.alert(
        'Permission required',
        'Location permission was declined. Phone Monitizor never collects coordinates without permission.'
      );
      return;
    }

    if (deviceId) await upsertDevicePermission(deviceId, 'location', true, 'granted');

    const current = await Location.getCurrentPositionAsync({
      accuracy: Location.Accuracy.High,
    });
    setSharing(true);
    setModeLabel(mode);
    await publishCoordinate(
      current.coords.latitude,
      current.coords.longitude,
      current.coords.accuracy,
      mode
    );

    if (mode === 'ongoing') {
      watchRef.current?.remove();
      watchRef.current = await Location.watchPositionAsync(
        {
          accuracy: Location.Accuracy.Balanced,
          timeInterval: 15000,
          distanceInterval: 15,
        },
        (loc) => {
          const now = Date.now();
          if (now - lastSyncRef.current < 15000) return;
          lastSyncRef.current = now;
          void publishCoordinate(
            loc.coords.latitude,
            loc.coords.longitude,
            loc.coords.accuracy,
            'ongoing'
          );
        }
      );
    }
  }

  async function stopSharing() {
    watchRef.current?.remove();
    watchRef.current = null;
    setSharing(false);
    setModeLabel('off');
    setCoords(null);
    if (deviceId) {
      await syncDeviceLocationState(deviceId, 'off');
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Location Sharing</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Coordinates are collected and visible on your parent&apos;s map only while sharing is active.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <MapPin size={22} color={sharing ? colors.success : colors.textSecondary} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {sharing
                ? modeLabel === 'ongoing'
                  ? 'Ongoing Location Sharing ON'
                  : 'One-Time Location Shared'
                : 'Location Sharing Off'}
            </Text>
          </View>

          {coords ? (
            <View style={{ gap: 4 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '500' }}>
                {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                Accuracy: ±{coords.acc != null ? Math.round(coords.acc) : '—'} m · Updated{' '}
                {new Date(coords.updatedAt).toLocaleTimeString()}
              </Text>
            </View>
          ) : (
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              Enable one-time or ongoing authorized location sharing below. You can stop anytime.
            </Text>
          )}

          {sharing ? (
            <TouchableOpacity
              onPress={() => void stopSharing()}
              style={[styles.btn, { backgroundColor: colors.danger }]}
            >
              <Text style={styles.btnText}>Stop Sharing</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ gap: 10 }}>
              <TouchableOpacity
                onPress={() => void startSharing('ongoing')}
                style={[styles.btn, { backgroundColor: colors.accent }]}
              >
                <Text style={styles.btnText}>Enable Ongoing Sharing</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => void startSharing('one_time')}
                style={[styles.secondaryBtn, { borderColor: colors.border }]}
              >
                <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '600' }}>
                  Share Location Once
                </Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 14, marginTop: -8 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  secondaryBtn: {
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
  },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
