# Native Screen Sharing Architecture (Android & iOS)

Plain mobile web browsers cannot capture the full device screen across apps. Phone Monitizor uses genuine OS-authorized APIs inside `apps/mobile` (Expo Development Build — **not** Expo Go):

## Android — MediaProjection
- Declared via `apps/mobile/plugins/withMediaProjection.js`:
  - `android.permission.FOREGROUND_SERVICE`
  - `android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION`
  - `app.phonemonitizor.mobile.ScreenShareForegroundService` with `android:foregroundServiceType="mediaProjection"`
- Workflow:
  1. Child approves the session request in Phone Monitizor.
  2. Kotlin native module (`PhoneMonitizorScreenShare`) launches `MediaProjectionManager.createScreenCaptureIntent()`.
  3. Android displays its **native system consent dialog**.
  4. Once accepted, a foreground service starts with a persistent, visible system notification containing a **Stop** action.
  5. Frames feed the encrypted WebRTC video track (`react-native-webrtc`).
  6. Stopping from either the OS notification, app Stop Sharing button, or parent dashboard tears down `MediaProjection` and closes the WebRTC connection immediately.

## iOS — ReplayKit Broadcast Upload Extension
- Requires an Xcode / EAS iOS build with an additional Broadcast Upload Extension target (`RPBroadcastSampleHandler`) sharing an App Group container with the main app.
- Workflow:
  1. Child taps Approve and selects the Phone Monitizor Broadcast Extension inside Apple's `RPSystemBroadcastPickerView`.
  2. iOS displays the persistent **red recording/broadcast indicator** in the status bar / Dynamic Island.
  3. `processSampleBuffer` encodes video frames and passes them into the encrypted WebRTC session.
  4. Tapping the red indicator or Stop Sharing ends the broadcast immediately.

## Windows & macOS Desktop
- Implemented directly in `apps/web` using `navigator.mediaDevices.getDisplayMedia({ video: true, audio: false })` over encrypted WebRTC, preserving the browser and OS sharing borders and Stop controls.
