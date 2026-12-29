package com.rajexam.prep;

import android.content.Context;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import android.os.ParcelFileDescriptor;
import android.print.PageRange;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintJob;
import android.print.PrintManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * Opens Android's print dialog for the AI Video Notes print sheet and
 * standalone PDF HTML exports. Choosing "Save as PDF" produces a real
 * vector A4 PDF entirely on the device.
 */
@CapacitorPlugin(name = "DishaPrint")
public class DishaPrintPlugin extends Plugin {
    private final Set<PrintJobRecord> activePrintJobs = new HashSet<>();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    /**
     * Tracks a temporary print WebView lifecycle so it is never destroyed while
     * Android's PrintManager may still dispatch onLayout()/onWrite() callbacks.
     */
    static final class PrintJobLifecycle {
        private final Runnable destroyAction;
        private final AtomicBoolean printStarted = new AtomicBoolean(false);
        private final AtomicBoolean destroyed = new AtomicBoolean(false);
        private final AtomicBoolean finished = new AtomicBoolean(false);
        private final AtomicBoolean destroyInvoked = new AtomicBoolean(false);

        PrintJobLifecycle(Runnable destroyAction) {
            this.destroyAction = destroyAction;
        }

        boolean markPrintStarted() {
            if (destroyed.get() || finished.get()) {
                return false;
            }
            return printStarted.compareAndSet(false, true);
        }

        boolean isPrintStarted() {
            return printStarted.get();
        }

        boolean isFinished() {
            return finished.get();
        }

        boolean shouldForwardToDelegate() {
            return !destroyed.get() && !finished.get();
        }

        void onFinish() {
            finished.set(true);
            destroyOnce();
        }

        void onDestroyRequested() {
            // Only destroy immediately when the print job has not yet been handed
            // to PrintManager; active jobs must survive until onFinish().
            if (!printStarted.get()) {
                destroyed.set(true);
                destroyOnce();
            }
        }

        void forceDestroy() {
            destroyed.set(true);
            destroyOnce();
        }

        private void destroyOnce() {
            if (destroyInvoked.compareAndSet(false, true) && destroyAction != null) {
                destroyAction.run();
            }
        }
    }

    private static final class PrintJobRecord {
        final WebView webView;
        PrintJobLifecycle lifecycle;
        Runnable triggerRunnable;
        Runnable fallbackRunnable;

        PrintJobRecord(WebView webView) {
            this.webView = webView;
        }
    }

    private static final class SafeWebViewPrintAdapter extends PrintDocumentAdapter {
        private final PrintDocumentAdapter delegate;
        private final PrintJobLifecycle lifecycle;
        private final Handler mainHandler;
        private final AtomicBoolean adapterFinished = new AtomicBoolean(false);

        SafeWebViewPrintAdapter(
                PrintDocumentAdapter delegate,
                PrintJobLifecycle lifecycle,
                Handler mainHandler
        ) {
            this.delegate = delegate;
            this.lifecycle = lifecycle;
            this.mainHandler = mainHandler;
        }

        private boolean canForward() {
            if (adapterFinished.get()) {
                return false;
            }
            return lifecycle == null || lifecycle.shouldForwardToDelegate();
        }

        @Override
        public void onStart() {
            if (!canForward()) {
                return;
            }
            try {
                delegate.onStart();
            } catch (Exception ignored) {}
        }

        @Override
        public void onLayout(
                PrintAttributes oldAttributes,
                PrintAttributes newAttributes,
                CancellationSignal cancellationSignal,
                LayoutResultCallback callback,
                Bundle extras
        ) {
            if (!canForward()) {
                if (callback != null) {
                    callback.onLayoutCancelled();
                }
                return;
            }
            try {
                delegate.onLayout(oldAttributes, newAttributes, cancellationSignal, callback, extras);
            } catch (Exception error) {
                if (callback != null) {
                    callback.onLayoutFailed(error.getMessage());
                }
            }
        }

        @Override
        public void onWrite(
                PageRange[] pages,
                ParcelFileDescriptor destination,
                CancellationSignal cancellationSignal,
                WriteResultCallback callback
        ) {
            if (!canForward()) {
                if (callback != null) {
                    callback.onWriteCancelled();
                }
                return;
            }
            try {
                delegate.onWrite(pages, destination, cancellationSignal, callback);
            } catch (Exception error) {
                if (callback != null) {
                    callback.onWriteFailed(error.getMessage());
                }
            }
        }

        @Override
        public void onFinish() {
            boolean shouldForward = adapterFinished.compareAndSet(false, true)
                    && (lifecycle == null || lifecycle.shouldForwardToDelegate());
            try {
                if (shouldForward) {
                    delegate.onFinish();
                }
            } catch (Exception ignored) {
            } finally {
                if (lifecycle != null) {
                    // Defer destroy until Chromium finishes unwinding the onFinish callback.
                    mainHandler.post(lifecycle::onFinish);
                }
            }
        }
    }

    private void cancelJobCallbacks(PrintJobRecord job) {
        if (job.triggerRunnable != null) {
            mainHandler.removeCallbacks(job.triggerRunnable);
            job.triggerRunnable = null;
        }
        if (job.fallbackRunnable != null) {
            mainHandler.removeCallbacks(job.fallbackRunnable);
            job.fallbackRunnable = null;
        }
    }

    private void destroyJobWebView(PrintJobRecord job) {
        cancelJobCallbacks(job);
        activePrintJobs.remove(job);
        try {
            job.webView.stopLoading();
            job.webView.destroy();
        } catch (Exception ignored) {}
    }

    private boolean startPrintJob(
            WebView targetWebView,
            String jobName,
            PluginCall call,
            AtomicBoolean callSettled,
            PrintJobLifecycle lifecycle
    ) {
        try {
            if (getActivity() == null || getActivity().isFinishing() || getActivity().isDestroyed()) {
                if (callSettled.compareAndSet(false, true)) {
                    call.reject("Activity is not active");
                }
                return false;
            }
            PrintManager printManager =
                    (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (printManager == null) {
                if (callSettled.compareAndSet(false, true)) {
                    call.reject("Android print service is not available");
                }
                return false;
            }

            PrintDocumentAdapter rawAdapter = targetWebView.createPrintDocumentAdapter(jobName);
            PrintDocumentAdapter adapter = new SafeWebViewPrintAdapter(rawAdapter, lifecycle, mainHandler);
            PrintAttributes attributes = new PrintAttributes.Builder()
                    .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                    .setResolution(new PrintAttributes.Resolution("disha", "disha", 600, 600))
                    .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                    .build();

            PrintJob printJob = printManager.print(jobName, adapter, attributes);
            if (printJob == null) {
                if (callSettled.compareAndSet(false, true)) {
                    call.reject("Could not open the print dialog");
                }
                return false;
            }
            if (callSettled.compareAndSet(false, true)) {
                call.resolve();
            }
            return true;
        } catch (Exception error) {
            if (callSettled.compareAndSet(false, true)) {
                call.reject("Could not open the print dialog", error);
            }
            return false;
        }
    }

    @PluginMethod
    public void print(PluginCall call) {
        final String jobName = call.getString("jobName", "Disha Video Notes");

        if (getActivity() == null) {
            call.reject("Activity is not available");
            return;
        }

        final AtomicBoolean callSettled = new AtomicBoolean(false);
        getActivity().runOnUiThread(() -> {
            WebView webView = getBridge() != null ? getBridge().getWebView() : null;
            if (webView == null) {
                if (callSettled.compareAndSet(false, true)) {
                    call.reject("WebView is not available");
                }
                return;
            }
            // Never destroy the main Capacitor bridge WebView when the print job finishes.
            startPrintJob(webView, jobName, call, callSettled, null);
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

        final AtomicBoolean callSettled = new AtomicBoolean(false);
        getActivity().runOnUiThread(() -> {
            PrintJobRecord job = null;
            try {
                final WebView printView = new WebView(getActivity());
                WebSettings settings = printView.getSettings();
                settings.setJavaScriptEnabled(false);
                settings.setAllowFileAccess(false);
                settings.setAllowContentAccess(false);
                settings.setLoadWithOverviewMode(true);
                settings.setUseWideViewPort(true);

                final PrintJobRecord jobRef = new PrintJobRecord(printView);
                job = jobRef;
                jobRef.lifecycle = new PrintJobLifecycle(() -> destroyJobWebView(jobRef));
                activePrintJobs.add(jobRef);

                final Runnable triggerPrint = () -> {
                    cancelJobCallbacks(jobRef);
                    if (!jobRef.lifecycle.markPrintStarted()) {
                        return;
                    }
                    boolean started = startPrintJob(
                            jobRef.webView,
                            jobName,
                            call,
                            callSettled,
                            jobRef.lifecycle
                    );
                    if (!started) {
                        jobRef.lifecycle.forceDestroy();
                    }
                };
                jobRef.triggerRunnable = triggerPrint;
                jobRef.fallbackRunnable = triggerPrint;

                printView.setWebViewClient(new WebViewClient() {
                    @Override
                    public void onPageFinished(WebView view, String url) {
                        if (!jobRef.lifecycle.shouldForwardToDelegate() || jobRef.lifecycle.isPrintStarted()) {
                            return;
                        }
                        // Brief delay so CSS layout and Devanagari glyphs settle before snapshotting.
                        mainHandler.postDelayed(triggerPrint, 250);
                    }

                    @Override
                    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                        if (!jobRef.lifecycle.isPrintStarted() && callSettled.compareAndSet(false, true)) {
                            call.reject("Print renderer stopped unexpectedly");
                        }
                        mainHandler.post(jobRef.lifecycle::forceDestroy);
                        return true;
                    }
                });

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
                if (job != null) {
                    job.lifecycle.forceDestroy();
                }
                if (callSettled.compareAndSet(false, true)) {
                    call.reject("Could not prepare document for printing", error);
                }
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        // Snapshot to avoid ConcurrentModificationException when unstarted jobs remove themselves.
        List<PrintJobRecord> jobs = new ArrayList<>(activePrintJobs);
        for (PrintJobRecord job : jobs) {
            if (!job.lifecycle.isPrintStarted()) {
                cancelJobCallbacks(job);
                job.lifecycle.onDestroyRequested();
            } else {
                // On Activity teardown, AOSP's PrintDocumentAdapterDelegate clears its adapter
                // and queued MyHandler messages inside onActivityDestroyed() before returning
                // to the main Looper without invoking onFinish(). Posting cleanup ensures the
                // WebView is destroyed only after teardown completes (never mid-onWrite()).
                mainHandler.post(job.lifecycle::forceDestroy);
            }
        }
        super.handleOnDestroy();
    }
}
