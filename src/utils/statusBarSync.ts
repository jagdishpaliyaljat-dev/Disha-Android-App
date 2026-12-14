import { isNativePlatform } from "./mobileAuthService";

// Keeps the native Android status bar in sync with the in-app theme.
// Without this the bar stays on the static styles.xml color (#F8FAFC)
// even in Charcoal/AMOLED mode, leaving a light strip above the dark header.
export async function syncNativeStatusBar(darkMode: boolean, amoledBlack: boolean): Promise<void> {
  if (!isNativePlatform()) return;
  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setBackgroundColor({
      color: amoledBlack ? "#000000" : darkMode ? "#130E26" : "#F8FAFC",
    });
    await StatusBar.setStyle({ style: darkMode ? Style.Dark : Style.Light });
  } catch {
    // Web/preview or plugin unavailable: no-op.
  }
}
