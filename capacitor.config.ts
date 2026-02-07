import type { CapacitorConfig } from '@capacitor/cli';

const isDev = process.env.NODE_ENV === 'development';

const config: CapacitorConfig = {
  appId: 'com.leadflow.ai',
  appName: 'LeadFlow AI',
  webDir: 'dist',
  // Server configuration for development
  // In production, remove the server block to use bundled assets
  ...(isDev && {
    server: {
      url: 'http://localhost:8080',
      cleartext: true,
    },
  }),
  plugins: {
    // Deep link handling for WhatsApp/LinkedIn
    App: {
      launchShowSplash: true,
      launchAutoHide: true,
    },
    // Push notifications (optional)
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
    // Haptic feedback for mobile interactions
    Haptics: {},
    // Status bar customization
    StatusBar: {
      style: 'dark',
      backgroundColor: '#0A1628',
    },
    // Keyboard handling
    Keyboard: {
      resize: 'body',
      resizeOnFullScreen: true,
    },
  },
  // iOS specific settings
  ios: {
    contentInset: 'automatic',
    scrollEnabled: true,
    allowsLinkPreview: true,
    // URL schemes for deep linking
    scheme: 'leadflow',
  },
  // Android specific settings
  android: {
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: isDev,
    // URL schemes for deep linking
    // Defined in AndroidManifest.xml
  },
};

export default config;

