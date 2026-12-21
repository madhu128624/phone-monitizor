// Expo Config Plugin: declares Android foreground services for transparent,
// OS-indicated camera assistance and authorized location sharing.
// Never suppresses OS privacy indicators or camera/location prompts.
const { withAndroidManifest } = require('expo/config-plugins');

module.exports = function withCameraAndLocationServices(config) {
  return withAndroidManifest(config, async (modConfig) => {
    const manifest = modConfig.modResults.manifest;
    if (!manifest['uses-permission']) {
      manifest['uses-permission'] = [];
    }

    const requiredPermissions = [
      'android.permission.FOREGROUND_SERVICE',
      'android.permission.FOREGROUND_SERVICE_CAMERA',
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

      const services = [
        {
          name: 'app.phonemonitizor.mobile.CameraAssistanceForegroundService',
          type: 'camera',
        },
        {
          name: 'app.phonemonitizor.mobile.LocationSharingForegroundService',
          type: 'location',
        },
      ];

      for (const svc of services) {
        const hasService = application.service.some(
          (entry) => entry.$?.['android:name'] === svc.name
        );
        if (!hasService) {
          application.service.push({
            $: {
              'android:name': svc.name,
              'android:enabled': 'true',
              'android:exported': 'false',
              'android:foregroundServiceType': svc.type,
            },
          });
        }
      }
    }

    return modConfig;
  });
};
