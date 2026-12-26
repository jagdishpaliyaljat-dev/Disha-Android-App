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
 * guarantees zero white strips and legible system bar icons in Light, Dark,
 * and AMOLED modes.
 */
@CapacitorPlugin(name = "DishaSystemBars")
public class SystemBarsPlugin extends Plugin {

    @PluginMethod
    public void sync(PluginCall call) {
        final String colorHex = call.getString("color", "#130E26");
        final boolean darkIcons = call.getBoolean("darkIcons", false);

        final int parsedColor;
        try {
            parsedColor = Color.parseColor(colorHex);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid color value: " + colorHex, e);
            return;
        }

        if (getActivity() == null) {
            call.resolve();
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                Window window = getActivity().getWindow();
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
