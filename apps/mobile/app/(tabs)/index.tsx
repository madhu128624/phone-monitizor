import { useCallback, useEffect, useState } from 'react';
import { Link } from 'expo-router';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Camera, MapPin, ShieldCheck, Smartphone } from 'lucide-react-native';
import {
  fetchPairedDeviceForCurrentUser,
  type MobileDeviceRecord,
} from '@/services/deviceSession';
import { useAppTheme } from '@/theme';

export default function DashboardTab() {
  const { colors } = useAppTheme();
  const [device, setDevice] = useState<MobileDeviceRecord | null>(null);
  const [parentName, setParentName] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetchPairedDeviceForCurrentUser();
    setDevice(res.device);
    setParentName(res.parentName);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Phone Monitizor</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          {device
            ? `Paired once with ${parentName ?? 'Parent Account'} · ${device.name}`
            : 'Camera assistance and authorized live location sharing.'}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <ShieldCheck size={22} color={colors.success} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Visible Consent Active
            </Text>
          </View>
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            Camera sessions and location sharing use native Android &amp; iOS permissions, keep system privacy indicators visible, and can be stopped anytime.
          </Text>
        </View>

        <View style={styles.grid}>
          <Link href="/(tabs)/location" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MapPin size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>Live Location</Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>
                {device && device.location_sharing_mode !== 'off'
                  ? `Sharing (${device.location_sharing_mode.replace('_', ' ')})`
                  : 'Authorized ongoing or one-time sharing'}
              </Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(tabs)/camera" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Camera size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>Camera Assistance</Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>
                Native camera &amp; WebRTC with visible OS indicator
              </Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(tabs)/devices" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Smartphone size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>
                {device ? 'Permissions & Pairing' : 'Pair This Device'}
              </Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>
                {device
                  ? 'Manage camera & location access or disconnect'
                  : 'Enter your parent’s pairing code once'}
              </Text>
            </TouchableOpacity>
          </Link>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 30, fontWeight: '700', letterSpacing: -0.6 },
  subtitle: { fontSize: 15, marginTop: -8 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  cardBody: { fontSize: 14, lineHeight: 20 },
  grid: { gap: 12 },
  tile: { borderRadius: 18, borderWidth: 1, padding: 18, gap: 6 },
  tileTitle: { fontSize: 16, fontWeight: '600' },
  tileSub: { fontSize: 13 },
});
