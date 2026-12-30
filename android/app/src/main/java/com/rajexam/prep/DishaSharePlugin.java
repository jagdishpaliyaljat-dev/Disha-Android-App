package com.rajexam.prep;

import android.content.Intent;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Receives Android ACTION_SEND (text/plain) share intents (e.g. YouTube app -> Share -> Disha PYQ)
 * for both cold-start and warm-start launches so AI Video Notes opens automatically with the link.
 */
@CapacitorPlugin(name = "DishaShare")
public class DishaSharePlugin extends Plugin {
    private static String pendingText = null;
    private static String pendingSubject = null;
    private static DishaSharePlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void captureIntent(Intent intent) {
        if (intent == null) return;
        if (!Intent.ACTION_SEND.equals(intent.getAction())) return;
        String type = intent.getType();
        if (type == null || !type.startsWith("text/")) return;

        String text = intent.getStringExtra(Intent.EXTRA_TEXT);
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        if ((text == null || text.trim().isEmpty()) && (subject == null || subject.trim().isEmpty())) {
            return;
        }

        pendingText = text != null ? text.trim() : "";
        pendingSubject = subject != null ? subject.trim() : "";

        // Clear extras so screen rotation / activity recreate does not replay the same share.
        intent.removeExtra(Intent.EXTRA_TEXT);
        intent.removeExtra(Intent.EXTRA_SUBJECT);
        intent.setAction(Intent.ACTION_MAIN);

        if (activeInstance != null) {
            JSObject payload = new JSObject();
            payload.put("text", pendingText);
            payload.put("subject", pendingSubject);
            activeInstance.notifyListeners("sharedText", payload, true);
        }
    }

    @PluginMethod
    public void getPendingShare(PluginCall call) {
        JSObject ret = new JSObject();
        if (pendingText != null || pendingSubject != null) {
            ret.put("text", pendingText != null ? pendingText : "");
            ret.put("subject", pendingSubject != null ? pendingSubject : "");
            ret.put("hasPending", true);
        } else {
            ret.put("text", "");
            ret.put("subject", "");
            ret.put("hasPending", false);
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void clearPendingShare(PluginCall call) {
        pendingText = null;
        pendingSubject = null;
        JSObject ret = new JSObject();
        ret.put("cleared", true);
        call.resolve(ret);
    }
}
