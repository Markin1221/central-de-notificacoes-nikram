import type { CapacitorConfig } from '@capacitor/cli';

const url = process.env.CENTRAL_URL;

const config: CapacitorConfig = {
  appId: 'com.nikram.central',
  appName: 'Central',
  webDir: 'offline',
  // Remote mode: the APK opens the published site, so every deploy updates the app.
  server: url ? { url, cleartext: false, errorPath: 'index.html', androidScheme: 'https' } : undefined,
  backgroundColor: '#08110D',
  plugins: {
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    StatusBar: { overlaysWebView: false, backgroundColor: '#08110D', style: 'DARK' },
  },
  android: { allowMixedContent: false },
};

export default config;
