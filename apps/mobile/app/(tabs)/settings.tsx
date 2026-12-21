import { useState } from 'react';
import { useRouter } from 'expo-router';
import {
  Alert,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { registerForPushNotificationsAsync } from '@/services/notifications';
import { hasNativeWebRtcModule } from '@/services/webrtc';
import { useAppTheme } from '@/theme';

export default function SettingsTab() {
  const router = useRouter();
  const { colors, isDark } = useAppTheme();
  const [pushToken, setPushToken] = useState<string | null>(null);
  const webRtcLinked = hasNativeWebRtcModule();

  async function handleSignOut() {
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.replace('/(auth)/login');
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Settings &amp; Privacy</Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
            Camera &amp; Location Indicators
          </Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {Platform.OS === 'android'
              ? 'Uses Android foreground services (camera & location) and keeps Android’s system privacy dots and notifications visible at all times.'
              : 'Uses iOS AVCaptureDevice and CoreLocation permissions with visible green/blue system status indicators.'}
          </Text>
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>
            WebRTC Engine: {webRtcLinked ? 'Native WebRTC linked' : 'Available once compiled with Dev Build'}
          </Text>
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Push Notifications</Text>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            {pushToken
              ? `Registered token: ${pushToken.slice(0, 28)}…`
              : 'Enable alerts for pairing approvals, camera requests, and session endings.'}
          </Text>
          <TouchableOpacity
            onPress={async () => {
              const token = await registerForPushNotificationsAsync();
              if (token) setPushToken(token);
              else {
                Alert.alert(
                  'Unavailable',
                  'Push tokens require a physical device and notification permission.'
                );
              }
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

        <TouchableOpacity
          onPress={() => void handleSignOut()}
          style={[styles.btn, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1 }]}
        >
          <Text style={{ color: colors.danger, fontSize: 15, fontWeight: '600' }}>Sign Out</Text>
        </TouchableOpacity>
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
