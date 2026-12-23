package com.rajexam.prep;

import android.graphics.Color;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private static final String TAG = "DishaMainActivity";
    private static final int LAUNCH_BG_COLOR = Color.parseColor("#130E26");
    private static final long RENDER_RECOVERY_COOLDOWN_MS = 10_000L;
    private static long lastRendererRecoveryMs = 0L;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(PasswordVaultPlugin.class);
        registerPlugin(DishaPrintPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        if (getSupportActionBar() != null) {
            getSupportActionBar().hide();
        }

        View decorView = getWindow().getDecorView();
        decorView.setBackgroundColor(LAUNCH_BG_COLOR);

        View rootView = decorView.findViewById(android.R.id.content);
        if (rootView != null) {
            ViewCompat.setOnApplyWindowInsetsListener(rootView, (v, windowInsets) -> {
                Insets insets = windowInsets.getInsets(WindowInsetsCompat.Type.systemBars());
                v.setPadding(insets.left, insets.top, insets.right, insets.bottom);
                return WindowInsetsCompat.CONSUMED;
            });
        }

        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.setBackgroundColor(LAUNCH_BG_COLOR);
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
    }
}
