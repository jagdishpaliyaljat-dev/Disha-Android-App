package com.rajexam.prep;

import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.facebook.FacebookSdk;
import com.facebook.appevents.AppEventsLogger;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "DishaMainActivity";
    private static final int LAUNCH_BG_COLOR = Color.parseColor("#0F0B1F");
    private static final long RENDER_RECOVERY_COOLDOWN_MS = 10_000L;
    private static long lastRendererRecoveryMs = 0L;

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        DishaSharePlugin.captureIntent(intent);
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PasswordVaultPlugin.class);
        registerPlugin(DishaPrintPlugin.class);
        registerPlugin(DishaPdfPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
        registerPlugin(DishaHapticsPlugin.class);
        registerPlugin(DishaSharePlugin.class);
        DishaSharePlugin.captureIntent(getIntent());
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }

        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(LAUNCH_BG_COLOR);

        WindowInsetsControllerCompat insetsController =
                WindowCompat.getInsetsController(getWindow(), decorView);
        if (insetsController != null) {
            insetsController.setAppearanceLightStatusBars(false);
            insetsController.setAppearanceLightNavigationBars(false);
        }

        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setBackgroundColor(LAUNCH_BG_COLOR);
                webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
                webView.setVerticalScrollBarEnabled(false);
                webView.setHorizontalScrollBarEnabled(false);
                webView.setHapticFeedbackEnabled(true);

                // Keep the WebView renderer prioritized while visible (reduces scroll jank
                // and background-kill churn on low/mid-tier Android OEM ROMs).
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    webView.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, true);
                }

                WebSettings settings = webView.getSettings();
                settings.setBuiltInZoomControls(false);
                settings.setDisplayZoomControls(false);
                settings.setSupportZoom(false);
                settings.setSaveFormData(false);
                settings.setGeolocationEnabled(false);
                settings.setMediaPlaybackRequiresUserGesture(true);
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
                settings.setCacheMode(WebSettings.LOAD_DEFAULT);

                // Pre-raster tiles slightly outside viewport for smoother 60fps scrolling,
                // skipping very low-RAM devices to avoid memory pressure / OOM.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    ActivityManager am = (ActivityManager) getSystemService(Context.ACTIVITY_SERVICE);
                    boolean isLowRam = am != null && am.isLowRamDevice();
                    if (!isLowRam) {
                        settings.setOffscreenPreRaster(true);
                    }
                }
            }
            getBridge().addWebViewListener(new WebViewListener() {
                @Override
                public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                    long now = SystemClock.elapsedRealtime();
                    boolean didCrash = detail != null && detail.didCrash();
                    Log.w(TAG, "WebView render process gone (didCrash=" + didCrash + ")");
                    if (now - lastRendererRecoveryMs > RENDER_RECOVERY_COOLDOWN_MS) {
                        lastRendererRecoveryMs = now;
                        runOnUiThread(() -> {
                            if (!isFinishing() && !isDestroyed()) {
                                recreate();
                            }
                        });
                        return true;
                    }
                    return false;
                }
            });
        }

        // Defer Meta (Facebook) SDK init off cold-start main thread until after first frame (F2).
        decorView.post(() -> {
            final java.util.concurrent.ExecutorService metaExec = Executors.newSingleThreadExecutor();
            metaExec.execute(() -> {
                try {
                    if (!FacebookSdk.isInitialized()) {
                        FacebookSdk.sdkInitialize(getApplicationContext());
                    }
                    AppEventsLogger.activateApp(getApplication());
                } catch (Exception e) {
                    Log.w(TAG, "Deferred Meta SDK init skipped: " + e.getMessage());
                } finally {
                    metaExec.shutdown();
                }
            });
        });
    }
}
