import { useState } from 'react';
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
import { useAppTheme } from '@/theme';

export default function LocationTab() {
  const { colors } = useAppTheme();
  const [sharing, setSharing] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lng: number; acc: number | null } | null>(null);

  async function shareOnce() {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      Alert.alert(
        'Permission required',
        'Location permission was declined. Phone Monitizor never collects coordinates without permission.'
      );
      return;
    }
    const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
    setCoords({
      lat: loc.coords.latitude,
      lng: loc.coords.longitude,
      acc: loc.coords.accuracy,
    });
    setSharing(true);
  }

  function stopSharing() {
    setSharing(false);
    setCoords(null);
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Location Sharing</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Coordinates are collected only while sharing is active.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <MapPin size={22} color={sharing ? colors.success : colors.textSecondary} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              {sharing ? 'Location Sharing Active' : 'Location Sharing Off'}
            </Text>
          </View>

          {coords ? (
            <View style={{ gap: 4 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 15, fontWeight: '500' }}>
                {coords.lat.toFixed(6)}, {coords.lng.toFixed(6)}
              </Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13 }}>
                Accuracy: ±{coords.acc != null ? Math.round(coords.acc) : '—'} m
              </Text>
            </View>
          ) : (
            <Text style={{ color: colors.textSecondary, fontSize: 14 }}>
              Tap below to request native OS location permission and share your current location once.
            </Text>
          )}

          {sharing ? (
            <TouchableOpacity
              onPress={stopSharing}
              style={[styles.btn, { backgroundColor: colors.danger }]}
            >
              <Text style={styles.btnText}>Stop Sharing</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => void shareOnce()}
              style={[styles.btn, { backgroundColor: colors.accent }]}
            >
              <Text style={styles.btnText}>Share Current Location</Text>
            </TouchableOpacity>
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
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
