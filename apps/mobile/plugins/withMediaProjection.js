// Expo Config Plugin: declares Android MediaProjection foreground service
// requirements cleanly in AndroidManifest.xml. Never suppresses OS privacy
// indicators or system consent dialogs.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withMediaProjection(config) {
  return withAndroidManifest(config, async (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    const requiredPermissions = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_MEDIA_PROJECTION',
      'android.permission.FOREGROUND_SERVICE_LOCATION',
    ];

    for (const perm of requiredPermissions) {
      const exists = manifest['uses-permission'].some(
        (item) => item.$?.['android:name'] === perm
      );
      if (!exists) {
        manifest['uses-permission'].push({
          $: { 'android:name': perm },
        });
      }
    }

    const application = manifest.application?.[0];
    if (application) {
      if (!application.service) {
        application.service = [];
      }
      const serviceName = 'app.phonemonitizor.mobile.ScreenShareForegroundService';
      const hasService = application.service.some(
        (svc) => svc.$?.['android:name'] === serviceName
      );
      if (!hasService) {
        application.service.push({
          $: {
            'android:name': serviceName,
            'android:enabled': 'true',
            'android:exported': 'false',
            'android:foregroundServiceType': 'mediaProjection',
          },
        });
      }
    }

    return modConfig;
  });
};
