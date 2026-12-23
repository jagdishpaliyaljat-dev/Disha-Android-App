import { registerPlugin } from "@capacitor/core";
import { isNativePlatform } from "./mobileAuthService";

interface SystemBarsPlugin {
  sync(options: { color: string; darkIcons: boolean }): Promise<void>;
}

const SystemBars = registerPlugin<SystemBarsPlugin>("SystemBars");

// Keeps the native Android window backdrop, status bar, and navigation bar
// icons in sync with the active in-app theme (including Android 15/16 targetSdk 36
// edge-to-edge where StatusBar.setBackgroundColor() is a no-op).
export async function syncNativeStatusBar(darkMode: boolean, amoledBlack: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  const color = amoledBlack ? "#000000" : darkMode ? "#130E26" : "#F8FAFC";
  const darkIcons = !darkMode && !amoledBlack;

  try {
    await SystemBars.sync({ color, darkIcons });
  } catch {
    // Older native binary without SystemBarsPlugin: fall back to StatusBar plugin.
  }

  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setBackgroundColor({ color });
    await StatusBar.setStyle({ style: darkIcons ? Style.Light : Style.Dark });
  } catch {
    // Web/preview or plugin unavailable: no-op.
  }
}
