import { useState } from 'react';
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

export default function DevicesTab() {
  const { colors } = useAppTheme();
  const [code, setCode] = useState('');
  const [deviceName, setDeviceName] = useState('Android Phone');

  async function handleRedeem() {
    const clean = code.toUpperCase().replace(/[\s-]/g, '');
    if (clean.length !== 8) {
      Alert.alert('Invalid code', 'Enter the 8-character pairing code from the Parent Dashboard.');
      return;
    }
    if (!supabase) {
      Alert.alert(
        'Preview Mode',
        'Connect Supabase credentials in apps/mobile/.env to redeem pairing codes across devices.'
      );
      return;
    }
    const { data, error } = await supabase.rpc('preview_pairing_code', {
      p_pairing_code: clean,
    });
    if (error || !data || data.length === 0) {
      Alert.alert('Code unavailable', error?.message ?? 'Code not found or expired.');
      return;
    }
    const invite = data[0];
    Alert.alert(
      'Approve Device Pairing?',
      `${invite.parent_name} (${invite.parent_email}) requests: ${invite.requested_permissions.join(', ')}`,
      [
        { text: 'Decline', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            const { error: redeemErr } = await supabase.rpc('redeem_pairing_code', {
              p_pairing_code: clean,
              p_device_name: deviceName.trim() || 'Mobile Device',
              p_platform: 'android',
              p_granted_permissions: invite.requested_permissions,
            });
            if (redeemErr) Alert.alert('Pairing failed', redeemErr.message);
            else {
              setCode('');
              Alert.alert('Paired', 'This device is now connected. You can revoke permissions anytime in Settings.');
            }
          },
        },
      ]
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Devices &amp; Pairing</Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Review parent identity and requested permissions before approving any connection.
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.label, { color: colors.textPrimary }]}>Device name</Text>
          <TextInput
            value={deviceName}
            onChangeText={setDeviceName}
            placeholder="e.g. Maya Pixel 9"
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary }]}
          />
          <Text style={[styles.label, { color: colors.textPrimary }]}>8-character pairing code</Text>
          <TextInput
            value={code}
            onChangeText={setCode}
            placeholder="XXXX-XXXX"
            autoCapitalize="characters"
            maxLength={9}
            placeholderTextColor={colors.textSecondary}
            style={[styles.input, { borderColor: colors.border, color: colors.textPrimary, fontWeight: '600' }]}
          />
          <TouchableOpacity
            onPress={() => void handleRedeem()}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Review Invitation</Text>
          </TouchableOpacity>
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
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 10 },
  label: { fontSize: 13, fontWeight: '600' },
  input: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, fontSize: 15 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center', marginTop: 6 },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
});
