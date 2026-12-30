import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.rajexam.prep',
  appName: 'Disha PYQ',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    allowNavigation: [
      '*.cashfree.com',
      'cashfree.com',
      'dishapyq.online',
      'www.dishapyq.online',
      'app.dishapyq.online'
    ]
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    SplashScreen: {
      // Unified splash (P0): stays until main.tsx hides it after first render,
      // so native -> HTML splash -> React splash is one seamless screen.
      launchAutoHide: false,
      launchFadeOutDuration: 150,
      backgroundColor: "#0F0B1F",
      androidScaleType: "CENTER_CROP",
      showSpinner: false
    },
    SystemBars: {
      insetsHandling: 'css',
      initialViewportFitValueHint: 'cover'
    },
    Keyboard: {
      resize: 'body'
    }
  }
};

export default config;
