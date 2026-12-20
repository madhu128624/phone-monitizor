import { Link } from 'expo-router';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Camera, MapPin, MonitorUp, ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '@/theme';

export default function DashboardTab() {
  const { colors } = useAppTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Phone Monitizor</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Your connected devices and active permissions.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View style={styles.row}>
            <ShieldCheck size={22} color={colors.success} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
              Visible Consent Active
            </Text>
          </View>
          <Text style={[styles.cardBody, { color: colors.textSecondary }]}>
            Camera, location, and screen-sharing sessions always require explicit device-owner approval and keep Android/iOS privacy indicators visible.
          </Text>
        </View>

        <View style={styles.grid}>
          <Link href="/(tabs)/location" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MapPin size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>Location</Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>Share when needed</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(tabs)/camera" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <Camera size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>Camera</Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>Native prompt</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(tabs)/settings" asChild>
            <TouchableOpacity
              style={[styles.tile, { backgroundColor: colors.surface, borderColor: colors.border }]}
            >
              <MonitorUp size={22} color={colors.accent} />
              <Text style={[styles.tileTitle, { color: colors.textPrimary }]}>Screen Share</Text>
              <Text style={[styles.tileSub, { color: colors.textSecondary }]}>MediaProjection / ReplayKit</Text>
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
