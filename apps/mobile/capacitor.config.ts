import type { CapacitorConfig } from '@capacitor/cli';

const url = process.env.CENTRAL_URL;

const config: CapacitorConfig = {
  appId: 'com.nikram.central',
  appName: 'Central',
  webDir: 'offline',
  // Remote mode: the APK opens the published site, so every deploy updates the app.
  server: url ? { url, cleartext: false, errorPath: 'index.html', androidScheme: 'https' } : undefined,
  backgroundColor: '#11161A',
  plugins: {
    PushNotifications: { presentationOptions: ['badge', 'sound', 'alert'] },
    StatusBar: { overlaysWebView: false, backgroundColor: '#11161A', style: 'DARK' },
  },
  android: { allowMixedContent: false },
};

export default config;
