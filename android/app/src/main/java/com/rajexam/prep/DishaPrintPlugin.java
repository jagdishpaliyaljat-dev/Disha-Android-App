package com.rajexam.prep;

import android.content.Context;
import android.os.Handler;
import android.os.Looper;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Opens Android's print dialog for the AI Video Notes print sheet and
 * standalone PDF HTML exports. Choosing "Save as PDF" produces a real
 * vector A4 PDF entirely on the device.
 */
@CapacitorPlugin(name = "DishaPrint")
public class DishaPrintPlugin extends Plugin {
    private WebView activePrintWebView;
    private boolean printDialogActive = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private void destroyPrintWebView() {
        printDialogActive = false;
        if (activePrintWebView != null) {
            try {
                activePrintWebView.stopLoading();
                activePrintWebView.destroy();
            } catch (Exception ignored) {}
            activePrintWebView = null;
        }
    }

    private void startPrintJob(WebView targetWebView, String jobName, PluginCall call) {
        try {
            if (getActivity() == null || getActivity().isFinishing() || getActivity().isDestroyed()) {
                call.reject("Activity is not active");
                return;
            }
            PrintManager printManager =
                    (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (printManager == null) {
                call.reject("Android print service is not available");
                return;
            }

            PrintDocumentAdapter adapter = targetWebView.createPrintDocumentAdapter(jobName);
            PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("disha", "disha", 600, 600))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();

            printManager.print(jobName, adapter, attributes);
            if (targetWebView == activePrintWebView) {
                printDialogActive = true;
            }
            call.resolve();
        } catch (Exception error) {
            call.reject("Could not open the print dialog", error);
        }
    }

    @PluginMethod
    public void print(PluginCall call) {
        final String jobName = call.getString("jobName", "Disha Video Notes");

        if (getActivity() == null) {
            call.reject("Activity is not available");
            return;
        }

        getActivity().runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView == null) {
                call.reject("WebView is not available");
                return;
            }
            startPrintJob(webView, jobName, call);
        });
    }

    @PluginMethod
    public void printHtml(PluginCall call) {
        final String html = call.getString("html", "");
        final String jobName = call.getString("jobName", "Disha PYQ Paper");

        if (html == null || html.trim().isEmpty()) {
            call.reject("HTML content is empty");
            return;
        }
        if (getActivity() == null) {
            call.reject("Activity is not available");
            return;
        }

        getActivity().runOnUiThread(() -> {
            try {
                mainHandler.removeCallbacksAndMessages(null);
                destroyPrintWebView();
                final WebView printView = new WebView(getActivity());
                WebSettings settings = printView.getSettings();
                settings.setJavaScriptEnabled(false);
                settings.setAllowFileAccess(false);
                settings.setAllowContentAccess(false);
                settings.setLoadWithOverviewMode(true);
                settings.setUseWideViewPort(true);

                final AtomicBoolean printStarted = new AtomicBoolean(false);
                final Runnable triggerPrint = () -> {
                    if (printView == activePrintWebView && printStarted.compareAndSet(false, true)) {
                        startPrintJob(printView, jobName, call);
                    }
                };

                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        // Brief delay so CSS layout and Devanagari glyphs settle before snapshotting.
                        mainHandler.postDelayed(triggerPrint, 250);
                    }
                });

                activePrintWebView = printView;
                printView.loadDataWithBaseURL(
                    "https://dishapyq.online/",
                    html,
                    "text/html",
                    "UTF-8",
                    null
                );

                // Safety fallback if external font stylesheets delay onPageFinished.
                mainHandler.postDelayed(triggerPrint, 2500);
            } catch (Exception error) {
                destroyPrintWebView();
                call.reject("Could not prepare document for printing", error);
            }
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        if (printDialogActive && activePrintWebView != null) {
            mainHandler.postDelayed(this::destroyPrintWebView, 300);
        }
    }

    @Override
    protected void handleOnDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        destroyPrintWebView();
        super.handleOnDestroy();
    }
}
