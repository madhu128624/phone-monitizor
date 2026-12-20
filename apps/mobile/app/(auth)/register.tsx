import { useState } from 'react';
import { Link, useRouter } from 'expo-router';
import {
  Alert,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '@/lib/supabase';
import { useAppTheme } from '@/theme';

export default function RegisterScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [role, setRole] = useState<'parent' | 'child'>('child');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleRegister() {
    if (fullName.trim().length < 2 || !email.includes('@') || password.length < 8) {
      Alert.alert('Check fields', 'Enter your name, a valid email, and an 8+ character password.');
      return;
    }
    if (!supabase) {
      Alert.alert('Preview Mode', 'Add Supabase env vars in apps/mobile/.env to register live accounts.');
      router.replace('/(tabs)');
      return;
    }
    try {
      setBusy(true);
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim(), role } },
      });
      if (error) {
        Alert.alert('Registration failed', error.message);
        return;
      }
      if (data.session) {
        router.replace('/(tabs)');
      } else {
        Alert.alert('Verify email', 'Check your inbox to confirm your account before signing in.');
        router.replace('/(auth)/login');
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Select your role on this device.
        </Text>

        <View style={styles.roleRow}>
          {(['parent', 'child'] as const).map((opt) => {
            const active = role === opt;
            return (
              <TouchableOpacity
                key={opt}
                onPress={() => setRole(opt)}
                style={[
                  styles.roleCard,
                  {
                    backgroundColor: active ? colors.accentSoft : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text style={[styles.roleTitle, { color: colors.textPrimary }]}>
                  {opt === 'parent' ? 'Parent' : 'Child / Owner'}
                </Text>
                <Text style={[styles.roleSub, { color: colors.textSecondary }]}>
                  {opt === 'parent' ? 'Manage paired devices' : 'Approve & control sharing'}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <TextInput
            value={fullName}
            onChangeText={setFullName}
            placeholder="Full name"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />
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
            placeholder="Password (min 8 chars)"
            placeholderTextColor={colors.textSecondary}
            secureTextEntry
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />
          <TouchableOpacity
            disabled={busy}
            onPress={() => void handleRegister()}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>
              {busy ? 'Creating…' : `Create ${role === 'parent' ? 'Parent' : 'Owner'} Account`}
            </Text>
          </TouchableOpacity>
        </View>

        <Link href="/(auth)/login" asChild>
          <TouchableOpacity style={styles.bottomLink}>
            <Text style={{ color: colors.textSecondary }}>
              Already registered? <Text style={{ color: colors.accent, fontWeight: '600' }}>Sign in</Text>
            </Text>
          </TouchableOpacity>
        </Link>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flexGrow: 1, justifyContent: 'center', padding: 22 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  subtitle: { fontSize: 15, marginTop: 4, marginBottom: 18 },
  roleRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  roleCard: { flex: 1, borderRadius: 16, borderWidth: 1.25, padding: 14 },
  roleTitle: { fontSize: 15, fontWeight: '600' },
  roleSub: { fontSize: 12, marginTop: 3 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 4 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  bottomLink: { alignItems: 'center', marginTop: 20 },
});
