package com.rajexam.prep;

import android.graphics.Color;
import android.view.View;
import android.view.Window;
import android.webkit.WebView;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Keeps the Android window/decorView background and status + navigation bar
 * icon contrast in sync with the active in-app theme on Android 7 through 16.
 * StatusBar.setBackgroundColor() is a no-op under targetSdk 36 edge-to-edge,
 * so updating the root background and WindowInsetsControllerCompat directly
 * guarantees zero white strips and legible system bar icons in Light and Dark
 * modes.
 */
@CapacitorPlugin(name = "DishaSystemBars")
public class SystemBarsPlugin extends Plugin {

    @PluginMethod
    public void sync(PluginCall call) {
        final String rawColorHex = call.getString("color", "#0F0B1F");
        final String colorHex = (rawColorHex == null || rawColorHex.trim().isEmpty()) ? "#0F0B1F" : rawColorHex.trim();
        final boolean darkIcons = call.getBoolean("darkIcons", false);

        final int parsedColor;
        try {
            parsedColor = Color.parseColor(colorHex);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid color value: " + colorHex, e);
            return;
        }

        final android.app.Activity activity = getActivity();
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.resolve();
            return;
        }

        activity.runOnUiThread(() -> {
            try {
                if (activity.isFinishing() || activity.isDestroyed()) {
                    call.resolve();
                    return;
                }
                Window window = activity.getWindow();
                if (window != null) {
                    View decorView = window.getDecorView();
                    if (decorView != null) {
                        decorView.setBackgroundColor(parsedColor);
                        WindowInsetsControllerCompat controller =
                                WindowCompat.getInsetsController(window, decorView);
                        if (controller != null) {
                            controller.setAppearanceLightStatusBars(darkIcons);
                            controller.setAppearanceLightNavigationBars(darkIcons);
                        }
                    }
                }
                if (getBridge() != null) {
                    WebView webView = getBridge().getWebView();
                    if (webView != null) {
                        webView.setBackgroundColor(parsedColor);
                    }
                }
                call.resolve();
            } catch (Exception error) {
                call.reject("Failed to sync system bars", error);
            }
        });
    }
}
