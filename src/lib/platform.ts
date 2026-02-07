/**
 * Mobile Platform Utilities
 * Detect and handle Capacitor native platform functionality
 * Works for both web and native Capacitor builds
 */

/**
 * Check if Capacitor is available
 */
function getCapacitor() {
  try {
    // Check if Capacitor is on the window object (it is in native apps)
    if (typeof window !== 'undefined' && (window as any).Capacitor) {
      return (window as any).Capacitor;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Check if running in a native mobile app (iOS/Android via Capacitor)
 */
export function isNativePlatform(): boolean {
  const cap = getCapacitor();
  return cap?.isNativePlatform?.() ?? false;
}

/**
 * Get the current platform (web, ios, android)
 */
export function getPlatform(): 'web' | 'ios' | 'android' {
  const cap = getCapacitor();
  return (cap?.getPlatform?.() as 'web' | 'ios' | 'android') ?? 'web';
}

/**
 * Check if running on iOS
 */
export function isIOS(): boolean {
  return getPlatform() === 'ios';
}

/**
 * Check if running on Android
 */
export function isAndroid(): boolean {
  return getPlatform() === 'android';
}

/**
 * Check if running in a web browser (not native)
 */
export function isWeb(): boolean {
  return !isNativePlatform();
}

/**
 * Get appropriate API base URL based on platform
 * In native apps, we need to use the full URL; in web, we can use the proxy
 */
export function getApiBaseUrl(): string {
  if (isNativePlatform()) {
    // For native apps, use the configured backend URL
    return import.meta.env.VITE_MOBILE_API_URL || import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
  }
  // For web, use relative path (handled by Vite proxy in dev)
  return import.meta.env.VITE_API_URL || '/api';
}

/**
 * Open external URL appropriately for the platform
 */
export async function openExternalUrl(url: string): Promise<void> {
  if (isNativePlatform()) {
    try {
      const { Browser } = await import('@capacitor/browser');
      await Browser.open({ url });
      return;
    } catch {
      // Fallback to window.open
    }
  }
  window.open(url, '_blank');
}

/**
 * Trigger haptic feedback on supported devices
 */
export async function hapticFeedback(style: 'light' | 'medium' | 'heavy' = 'light'): Promise<void> {
  if (!isNativePlatform()) return;
  
  try {
    const { Haptics, ImpactStyle } = await import('@capacitor/haptics');
    const styleMap = {
      light: ImpactStyle.Light,
      medium: ImpactStyle.Medium,
      heavy: ImpactStyle.Heavy,
    };
    await Haptics.impact({ style: styleMap[style] });
  } catch {
    // Haptics not available, silently fail
  }
}

/**
 * Get device info
 */
export async function getDeviceInfo() {
  if (!isNativePlatform()) {
    return {
      platform: 'web' as const,
      model: navigator.userAgent,
      operatingSystem: navigator.platform,
      isVirtual: false,
    };
  }
  
  try {
    const { Device } = await import('@capacitor/device');
    return await Device.getInfo();
  } catch {
    return null;
  }
}

/**
 * Check if network is available
 */
export async function isNetworkAvailable(): Promise<boolean> {
  if (!isNativePlatform()) {
    return navigator.onLine;
  }
  
  try {
    const { Network } = await import('@capacitor/network');
    const status = await Network.getStatus();
    return status.connected;
  } catch {
    return navigator.onLine;
  }
}
