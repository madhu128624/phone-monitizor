import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import {
  Alert,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { useAppTheme } from '@/theme';

export default function LoginScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleLogin() {
    if (!email.trim() || password.length < 8) {
      Alert.alert('Invalid input', 'Enter your email and an 8+ character password.');
      return;
    }
    if (!supabase) {
      Alert.alert(
        'Preview Mode',
        'Set EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in apps/mobile/.env to sign in with live Supabase Auth.'
      );
      router.replace('/(tabs)');
      return;
    }
    try {
      setBusy(true);
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        Alert.alert('Sign in failed', error.message);
        return;
      }
      router.replace('/(tabs)');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Welcome back</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Sign in to Phone Monitizor.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="Email address"
            placeholderTextColor={colors.textSecondary}
            autoCapitalize="none"
            keyboardType="email-address"
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="Password"
            placeholderTextColor={colors.textSecondary}
            secureTextEntry
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />

          <TouchableOpacity
            disabled={busy}
            onPress={() => void handleLogin()}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>{busy ? 'Signing in…' : 'Sign In'}</Text>
          </TouchableOpacity>

          <Link href="/(auth)/forgot-password" asChild>
            <TouchableOpacity style={styles.linkRow}>
              <Text style={{ color: colors.accent, fontWeight: '500' }}>Forgot password?</Text>
            </TouchableOpacity>
          </Link>
        </View>

        <Link href="/(auth)/register" asChild>
          <TouchableOpacity style={styles.bottomLink}>
            <Text style={{ color: colors.textSecondary }}>
              Need an account? <Text style={{ color: colors.accent, fontWeight: '600' }}>Register</Text>
            </Text>
          </TouchableOpacity>
        </Link>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', paddingHorizontal: 22 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 15, marginTop: 4, marginBottom: 20 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  linkRow: { alignItems: 'center', paddingTop: 6 },
  bottomLink: { alignItems: 'center', marginTop: 20 },
});
