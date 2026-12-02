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
      'disha-2020.vercel.app',
      'disha2020.in',
      'www.disha2020.in'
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
      backgroundColor: "#171329",
      androidScaleType: "CENTER_CROP",
      showSpinner: false
    },
    SocialLogin: {
      google: {
        webClientId: '30041667176-vftn1ar5sj8qmtsv3rh81hl11kdd18b0.apps.googleusercontent.com'
      }
    }
  }
};

export default config;
