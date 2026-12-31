package com.rajexam.prep;

import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Saves generated PDF bytes reliably on Android devices without requiring
 * runtime storage permissions on Android 10+ (MediaStore.Downloads), and
 * falls back to FileProvider cache URIs on Android 7-9 (API 24-28).
 */
@CapacitorPlugin(name = "DishaPdf")
public class DishaPdfPlugin extends Plugin {
    private static final String SUBFOLDER = "DishaPYQ";
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();

    private static String sanitizeFilename(String rawName) {
        String name = rawName == null ? "" : rawName.trim();
        // Strip any directory traversal or filesystem-reserved characters
        name = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]+", "_").replaceAll("\\.\\.+", "_").trim();
        if (name.isEmpty()) {
            name = "Disha_PYQ";
        }
        if (name.length() > 120) {
            String base = name.toLowerCase().endsWith(".pdf") ? name.substring(0, name.length() - 4) : name;
            name = base.substring(0, Math.min(base.length(), 116));
        }
        if (!name.toLowerCase().endsWith(".pdf")) {
            name = name + ".pdf";
        }
        return name;
    }

    private static final int BASE64_CHUNK_CHARS = 16 * 1024; // multiple of 4

    /**
     * Streams a base64 string into an OutputStream in fixed 16 KB aligned chunks
     * so large PDFs do not allocate a full-size byte[] copy on the Java heap (F12).
     */
    private static long streamDecodeBase64ToOutput(String cleanBase64, OutputStream out) throws Exception {
        byte[] encodedChunk = new byte[BASE64_CHUNK_CHARS];
        int chunkLen = 0;
        long totalBytes = 0;
        int strLen = cleanBase64.length();

        for (int i = 0; i < strLen; i++) {
            char c = cleanBase64.charAt(i);
            if (c == '\n' || c == '\r' || c == ' ' || c == '\t') {
                continue;
            }
            if (c > 127) {
                throw new IllegalArgumentException("Invalid character in base64 PDF payload");
            }
            encodedChunk[chunkLen++] = (byte) c;
            if (chunkLen == BASE64_CHUNK_CHARS) {
                byte[] decoded = Base64.decode(encodedChunk, 0, chunkLen, Base64.DEFAULT);
                if (decoded != null && decoded.length > 0) {
                    out.write(decoded);
                    totalBytes += decoded.length;
                }
                chunkLen = 0;
            }
        }

        if (chunkLen > 0) {
            byte[] decoded = Base64.decode(encodedChunk, 0, chunkLen, Base64.DEFAULT);
            if (decoded != null && decoded.length > 0) {
                out.write(decoded);
                totalBytes += decoded.length;
            }
        }
        return totalBytes;
    }

    @PluginMethod
    public void savePdf(PluginCall call) {
        final String rawBase64 = call.getString("base64", "");
        final String safeName = sanitizeFilename(call.getString("filename", "Disha_PYQ.pdf"));
        final boolean openAfterSave = call.getBoolean("openAfterSave", true);

        if (rawBase64 == null) {
            call.reject("PDF data is empty");
            return;
        }
        boolean hasNonWhitespace = false;
        for (int i = 0; i < rawBase64.length(); i++) {
            if (!Character.isWhitespace(rawBase64.charAt(i))) {
                hasNonWhitespace = true;
                break;
            }
        }
        if (!hasNonWhitespace) {
            call.reject("PDF data is empty");
            return;
        }

        final Context context = getContext();
        if (context == null) {
            call.reject("Android context is not available");
            return;
        }

        ioExecutor.execute(() -> {
            Uri pendingUri = null;
            try {
                int startIdx = 0;
                int endIdx = rawBase64.length();
                while (startIdx < endIdx && Character.isWhitespace(rawBase64.charAt(startIdx))) {
                    startIdx++;
                }
                while (endIdx > startIdx && Character.isWhitespace(rawBase64.charAt(endIdx - 1))) {
                    endIdx--;
                }
                String cleanBase64 = rawBase64;
                if (endIdx - startIdx >= 5 && rawBase64.startsWith("data:", startIdx)) {
                    int commaIdx = rawBase64.indexOf(',', startIdx);
                    if (commaIdx >= startIdx && commaIdx < endIdx) {
                        startIdx = commaIdx + 1;
                    }
                }
                if (startIdx > 0 || endIdx < rawBase64.length()) {
                    cleanBase64 = rawBase64.substring(startIdx, endIdx);
                }

                long totalBytes;
                Uri savedUri;
                String location;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver resolver = context.getContentResolver();
                    ContentValues values = new ContentValues();
                    values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                    values.put(MediaStore.Downloads.MIME_TYPE, "application/pdf");
                    values.put(
                        MediaStore.Downloads.RELATIVE_PATH,
                        Environment.DIRECTORY_DOWNLOADS + File.separator + SUBFOLDER
                    );
                    values.put(MediaStore.Downloads.IS_PENDING, 1);

                    pendingUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                    if (pendingUri == null) {
                        call.reject("Could not create file in Downloads");
                        return;
                    }

                    try (OutputStream out = resolver.openOutputStream(pendingUri)) {
                        if (out == null) {
                            resolver.delete(pendingUri, null, null);
                            pendingUri = null;
                            call.reject("Could not open Downloads output stream");
                            return;
                        }
                        totalBytes = streamDecodeBase64ToOutput(cleanBase64, out);
                        out.flush();
                    }

                    if (totalBytes == 0) {
                        resolver.delete(pendingUri, null, null);
                        pendingUri = null;
                        call.reject("Decoded PDF bytes are empty");
                        return;
                    }

                    ContentValues publishValues = new ContentValues();
                    publishValues.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(pendingUri, publishValues, null, null);

                    savedUri = pendingUri;
                    pendingUri = null;
                    location = "Downloads/" + SUBFOLDER + "/" + safeName;
                } else {
                    File pdfDir = new File(context.getCacheDir(), "pdfs");
                    if (!pdfDir.exists() && !pdfDir.mkdirs()) {
                        call.reject("Could not create PDF cache directory");
                        return;
                    }
                    // Prune stale cached PDFs (>24h old) on Android 7-9 so cache does not grow unbounded.
                    File[] existingFiles = pdfDir.listFiles();
                    if (existingFiles != null) {
                        long cutoff = System.currentTimeMillis() - (24L * 60L * 60L * 1000L);
                        for (File f : existingFiles) {
                            if (f.isFile() && f.lastModified() < cutoff) {
                                //noinspection ResultOfMethodCallIgnored
                                f.delete();
                            }
                        }
                    }
                    File outFile = new File(pdfDir, safeName);
                    try (FileOutputStream out = new FileOutputStream(outFile)) {
                        totalBytes = streamDecodeBase64ToOutput(cleanBase64, out);
                        out.flush();
                    }
                    if (totalBytes == 0) {
                        outFile.delete();
                        call.reject("Decoded PDF bytes are empty");
                        return;
                    }
                    savedUri = FileProvider.getUriForFile(
                        context,
                        context.getPackageName() + ".fileprovider",
                        outFile
                    );
                    location = outFile.getAbsolutePath();
                }

                boolean opened = false;
                final android.app.Activity activity = getActivity();
                if (openAfterSave && savedUri != null && activity != null) {
                    final Uri uriToOpen = savedUri;
                    final boolean[] openResult = new boolean[] { false };
                    final Object lock = new Object();
                    activity.runOnUiThread(() -> {
                        synchronized (lock) {
                            try {
                                Intent viewIntent = new Intent(Intent.ACTION_VIEW);
                                viewIntent.setDataAndType(uriToOpen, "application/pdf");
                                viewIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                Intent chooser = Intent.createChooser(viewIntent, "Open PDF");
                                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                if (!activity.isFinishing() && !activity.isDestroyed()) {
                                    activity.startActivity(chooser);
                                    openResult[0] = true;
                                } else {
                                    openResult[0] = false;
                                }
                            } catch (ActivityNotFoundException ignored) {
                                openResult[0] = false;
                            } catch (Exception ignored) {
                                openResult[0] = false;
                            } finally {
                                lock.notifyAll();
                            }
                        }
                    });
                    synchronized (lock) {
                        try {
                            lock.wait(1500);
                        } catch (InterruptedException ignored) {
                            Thread.currentThread().interrupt();
                        }
                        opened = openResult[0];
                    }
                }

                JSObject result = new JSObject();
                result.put("saved", true);
                result.put("uri", savedUri.toString());
                result.put("filename", safeName);
                result.put("location", location);
                result.put("bytes", totalBytes);
                result.put("opened", opened);
                call.resolve(result);
            } catch (IllegalArgumentException e) {
                if (pendingUri != null) {
                    try {
                        context.getContentResolver().delete(pendingUri, null, null);
                    } catch (Exception ignored) {}
                }
                call.reject("Invalid base64 PDF payload", e);
            } catch (Exception e) {
                if (pendingUri != null) {
                    try {
                        context.getContentResolver().delete(pendingUri, null, null);
                    } catch (Exception ignored) {}
                }
                call.reject("Failed to save PDF: " + e.getMessage(), e);
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        ioExecutor.shutdownNow();
        super.handleOnDestroy();
    }
}
