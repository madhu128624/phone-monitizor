import { useState } from 'react';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useAppTheme } from '@/theme';

export default function CameraTab() {
  const { colors } = useAppTheme();
  const [permission, requestPermission] = useCameraPermissions();
  const [active, setActive] = useState(false);
  const [facing, setFacing] = useState<'front' | 'back'>('front');

  if (active && permission?.granted) {
    return (
      <View style={styles.full}>
        <CameraView style={StyleSheet.absoluteFill} facing={facing} />
        <SafeAreaView style={styles.overlay}>
          <View style={styles.banner}>
            <View style={styles.redDot} />
            <Text style={styles.bannerText}>Camera Session Active</Text>
          </View>
          <View style={styles.controls}>
            <TouchableOpacity
              onPress={() => setFacing((f) => (f === 'front' ? 'back' : 'front'))}
              style={[styles.ctrlBtn, { backgroundColor: 'rgba(28,28,33,0.85)' }]}
            >
              <Text style={styles.btnText}>Flip Camera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setActive(false)}
              style={[styles.ctrlBtn, { backgroundColor: '#FF3B30' }]}
            >
              <Text style={styles.btnText}>Stop Sharing</Text>
            </TouchableOpacity>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]}>
      <View style={styles.content}>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Camera Assistance</Text>
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.body, { color: colors.textSecondary }]}>
            Camera access only starts when you explicitly tap Start Camera Session. The operating system camera privacy indicator always remains visible.
          </Text>
          <TouchableOpacity
            onPress={async () => {
              const res = permission?.granted ? permission : await requestPermission();
              if (res.granted) setActive(true);
            }}
            style={[styles.btn, { backgroundColor: colors.accent }]}
          >
            <Text style={styles.btnText}>Start Camera Session</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  full: { flex: 1, backgroundColor: '#000' },
  content: { padding: 20, gap: 16 },
  title: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  card: { borderRadius: 20, borderWidth: 1, padding: 18, gap: 14 },
  body: { fontSize: 14, lineHeight: 20 },
  btn: { borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '600' },
  overlay: { flex: 1, justifyContent: 'space-between', padding: 20 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    alignSelf: 'center',
    backgroundColor: 'rgba(28,28,33,0.85)',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 999,
  },
  redDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#FF3B30' },
  bannerText: { color: '#FFFFFF', fontWeight: '600', fontSize: 13 },
  controls: { flexDirection: 'row', gap: 12 },
  ctrlBtn: { flex: 1, borderRadius: 999, paddingVertical: 14, alignItems: 'center' },
});
