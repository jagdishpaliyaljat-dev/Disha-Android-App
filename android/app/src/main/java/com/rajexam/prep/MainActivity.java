package com.rajexam.prep;

import android.graphics.Color;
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
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "DishaMainActivity";
    private static final int LAUNCH_BG_COLOR = Color.parseColor("#0F0B1F");
    private static final long RENDER_RECOVERY_COOLDOWN_MS = 10_000L;
    private static long lastRendererRecoveryMs = 0L;
    private ExecutorService initExecutor;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PasswordVaultPlugin.class);
        registerPlugin(DishaPrintPlugin.class);
        registerPlugin(DishaPdfPlugin.class);
        registerPlugin(SystemBarsPlugin.class);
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

                WebSettings settings = webView.getSettings();
                settings.setBuiltInZoomControls(false);
                settings.setDisplayZoomControls(false);
                settings.setSupportZoom(false);
                settings.setSaveFormData(false);
                settings.setMediaPlaybackRequiresUserGesture(true);
                settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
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
        initExecutor = Executors.newSingleThreadExecutor();
        decorView.post(() -> {
            ExecutorService executor = initExecutor;
            if (executor == null || executor.isShutdown()) {
                return;
            }
            executor.execute(() -> {
                try {
                    if (!FacebookSdk.isInitialized()) {
                        FacebookSdk.sdkInitialize(getApplicationContext());
                    }
                    AppEventsLogger.activateApp(getApplication());
                } catch (Exception e) {
                    Log.w(TAG, "Deferred Meta SDK init skipped: " + e.getMessage());
                }
            });
        });
    }

    @Override
    public void onDestroy() {
        if (initExecutor != null) {
            initExecutor.shutdownNow();
            initExecutor = null;
        }
        super.onDestroy();
    }
}
