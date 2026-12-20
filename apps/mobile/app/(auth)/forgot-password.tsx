import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Alert, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { supabase } from '@/lib/supabase';
import { useAppTheme } from '@/theme';

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { colors } = useAppTheme();
  const [email, setEmail] = useState('');

  async function handleReset() {
    if (!email.includes('@')) {
      Alert.alert('Enter email', 'Provide the email address linked to your account.');
      return;
    }
    if (!supabase) {
      Alert.alert('Preview Mode', 'Connect Supabase env vars to send password reset emails.');
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim());
    if (error) {
      Alert.alert('Error', error.message);
      return;
    }
    Alert.alert('Check your email', 'If that account exists, a reset link was sent.');
    router.back();
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.container}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Reset password</Text>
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
          <TouchableOpacity onPress={() => void handleReset()} style={[styles.btn, { backgroundColor: colors.accent }]}>
            <Text style={styles.btnText}>Send Reset Link</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.back()} style={styles.back}>
            <Text style={{ color: colors.accent, fontWeight: '500' }}>Back to Sign In</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: { flex: 1, justifyContent: 'center', padding: 22 },
  title: { fontSize: 26, fontWeight: '700', marginBottom: 18 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 12 },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  back: { alignItems: 'center', paddingTop: 6 },
});
