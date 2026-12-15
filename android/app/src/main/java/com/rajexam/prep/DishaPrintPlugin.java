package com.rajexam.prep;

import android.content.Context;
import android.print.PrintAttributes;
import android.print.PrintDocumentAdapter;
import android.print.PrintManager;
import android.webkit.WebView;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Opens Android's print dialog for the AI Video Notes print sheet.
 * Choosing "Save as PDF" produces a real A4 PDF entirely on the device.
 * (Adapted from NoteTube-AI's NotePrintPlugin; same Capacitor bridge pattern
 * as PasswordVaultPlugin.)
 */
@CapacitorPlugin(name = "DishaPrint")
public class DishaPrintPlugin extends Plugin {

    @PluginMethod
    public void print(PluginCall call) {
        final String jobName = call.getString("jobName", "Disha Video Notes");

        getActivity().runOnUiThread(() -> {
            try {
                WebView webView = getBridge().getWebView();
                PrintManager printManager =
                        (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
                if (printManager == null) {
                    call.reject("Android print service is not available");
                    return;
                }

                PrintDocumentAdapter adapter = webView.createPrintDocumentAdapter(jobName);
                PrintAttributes attributes = new PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setResolution(new PrintAttributes.Resolution("disha", "disha", 600, 600))
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build();

                printManager.print(jobName, adapter, attributes);
                call.resolve();
            } catch (Exception error) {
                call.reject("Could not open the print dialog", error);
            }
        });
    }
}
