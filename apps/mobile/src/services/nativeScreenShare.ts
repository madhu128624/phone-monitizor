import { NativeModules, Platform } from 'react-native';

export interface NativeScreenShareStatus {
  available: boolean;
  mechanism: 'Android MediaProjection' | 'iOS ReplayKit Broadcast Extension' | 'Unsupported';
  reason?: string;
}

const nativeBridge = NativeModules.PhoneMonitizorScreenShare as
  | {
      requestConsentAndStart?: () => Promise<{ started: boolean }>;
      stop?: () => Promise<void>;
    }
  | undefined;

export function getNativeScreenShareStatus(): NativeScreenShareStatus {
  if (Platform.OS === 'android') {
    if (nativeBridge?.requestConsentAndStart) {
      return { available: true, mechanism: 'Android MediaProjection' };
    }
    return {
      available: false,
      mechanism: 'Android MediaProjection',
      reason:
        'Compile the Expo Development Build (`npx expo prebuild --platform android && npx expo run:android`) and attach the Kotlin ScreenShareModule to present the system MediaProjection consent dialog.',
    };
  }

  if (Platform.OS === 'ios') {
    if (nativeBridge?.requestConsentAndStart) {
      return { available: true, mechanism: 'iOS ReplayKit Broadcast Extension' };
    }
    return {
      available: false,
      mechanism: 'iOS ReplayKit Broadcast Extension',
      reason:
        'Requires an iOS Xcode / EAS build containing the ReplayKit Broadcast Upload Extension target and shared App Group container.',
    };
  }

  return { available: false, mechanism: 'Unsupported' };
}

export async function startNativeScreenShare(): Promise<boolean> {
  if (!nativeBridge?.requestConsentAndStart) {
    throw new Error(getNativeScreenShareStatus().reason ?? 'Native screen-share module unavailable.');
  }
  const result = await nativeBridge.requestConsentAndStart();
  return result.started;
}

export async function stopNativeScreenShare(): Promise<void> {
  if (nativeBridge?.stop) {
    await nativeBridge.stop();
  }
}
