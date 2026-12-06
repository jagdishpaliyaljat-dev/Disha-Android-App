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
      'www.dishapyq.online'
    ]
  },
  android: {
    allowMixedContent: false,
    webContentsDebuggingEnabled: false
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: true,
      backgroundColor: "#130E26",
      androidScaleType: "CENTER_CROP",
      showSpinner: false
    },
    SocialLogin: {
      google: {
        webClientId: '38055495414-iolqtsqpf2o5o6fbc77fvnql8na8vbam.apps.googleusercontent.com'
      }
    }
  }
};

export default config;
