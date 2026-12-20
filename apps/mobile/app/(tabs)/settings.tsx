import { useState } from 'react';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getNativeScreenShareStatus } from '@/services/nativeScreenShare';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { useAppTheme } from '@/theme';

export default function SettingsTab() {
  const { colors, isDark } = useAppTheme();
  const [pushToken, setPushToken] = useState<string | null>(null);
  const screenStatus = getNativeScreenShareStatus();

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Settings &amp; Permissions</Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Native Screen Sharing
          </Text>
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>
            {screenStatus.mechanism} · {screenStatus.available ? 'Ready' : 'Native build required'}
          </Text>
          {screenStatus.reason ? (
            <Text style={[styles.body, { color: colors.textSecondary }]}>
              {screenStatus.reason}
            </Text>
          ) : null}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Push Notifications</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {pushToken
              ? `Registered token: ${pushToken.slice(0, 28)}…`
              : 'Enable alerts for pairing requests, camera/screen prompts, and session endings.'}
          </Text>
          <TouchableOpacity
            onPress={async () => {
              const token = await registerForPushNotificationsAsync();
              if (token) setPushToken(token);
              else Alert.alert('Unavailable', 'Push tokens require a physical device and notification permission.');
            }}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Enable Push Alerts</Text>
          </TouchableOpacity>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Appearance</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Active system theme: {isDark ? 'Dark' : 'Light'} (follows OS setting automatically).
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 10 },
  cardTitle: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 14, lineHeight: 20 },
  btn: { borderRadius: 999, paddingVertical: 13, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
