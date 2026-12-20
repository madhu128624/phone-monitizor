import { Link } from 'expo-router';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import { useAppTheme } from '@/theme';

export default function WelcomeScreen() {
  const { colors } = useAppTheme();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <View style={[styles.iconBox, { backgroundColor: colors.accent }]}>
          <ShieldCheck size={34} color="#FFFFFF" strokeWidth={2} />
        </View>

        <Text style={[styles.title, { color: colors.textPrimary }]}>Phone Monitizor</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Consent-first remote parental assistance with visible system permission indicators and instant Stop Sharing control.
        </Text>

        <View style={styles.actions}>
          <Link href="/(auth)/register" asChild>
            <TouchableOpacity style={[styles.primaryBtn, { backgroundColor: colors.accent }]}>
              <Text style={styles.primaryLabel}>Create Account</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(auth)/login" asChild>
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.secondaryLabel, { color: colors.textPrimary }]}>Sign In</Text>
            </TouchableOpacity>
          </Link>

          <Link href="/(tabs)" asChild>
            <TouchableOpacity style={styles.ghostBtn}>
              <Text style={[styles.ghostLabel, { color: colors.accent }]}>
                Open Local Preview
              </Text>
            </TouchableOpacity>
          </Link>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  iconBox: {
    width: 68,
    height: 68,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 24,
  },
  title: { fontSize: 32, fontWeight: '700', letterSpacing: -0.6, textAlign: 'center' },
  subtitle: {
    fontSize: 16,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 12,
    maxWidth: 320,
  },
  actions: { width: '100%', maxWidth: 340, marginTop: 38, gap: 12 },
  primaryBtn: { borderRadius: 999, paddingVertical: 15, alignItems: 'center' },
  primaryLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  secondaryBtn: { borderRadius: 999, paddingVertical: 15, alignItems: 'center', borderWidth: 1 },
  secondaryLabel: { fontSize: 16, fontWeight: '600' },
  ghostBtn: { paddingVertical: 10, alignItems: 'center' },
  ghostLabel: { fontSize: 14, fontWeight: '600' },
});
