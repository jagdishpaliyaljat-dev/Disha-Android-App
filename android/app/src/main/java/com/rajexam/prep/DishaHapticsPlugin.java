package com.rajexam.prep;

import android.content.Context;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Amplitude-controlled haptic feedback plugin for Android.
 *
 * Capacitor's built-in @capacitor/haptics plugin has no intensity parameter and
 * its NotificationType.WARNING runs a continuous 210ms waveform at amplitude 255
 * with zero silence gaps, which feels harsh during rapid MCQ practice.
 * This plugin defaults to scale = 0.4f (~60% softer) using VibrationEffect
 * amplitude control on Android 8+ (API 26+).
 */
@CapacitorPlugin(name = "DishaHaptics")
public class DishaHapticsPlugin extends Plugin {
    static final float DEFAULT_SCALE = 0.4f;
    static final float MIN_SCALE = 0.1f;
    static final float MAX_SCALE = 1.0f;

    static final class Waveform {
        final long[] timings;
        final int[] amplitudes;

        Waveform(long[] timings, int[] amplitudes) {
            this.timings = timings;
            this.amplitudes = amplitudes;
        }
    }

    static float clampScale(float rawScale) {
        if (Float.isNaN(rawScale) || Float.isInfinite(rawScale)) {
            return DEFAULT_SCALE;
        }
        if (rawScale < MIN_SCALE) return MIN_SCALE;
        if (rawScale > MAX_SCALE) return MAX_SCALE;
        return rawScale;
    }

    static int scaleAmplitude(int baseAmplitude, float scale) {
        if (baseAmplitude <= 0) return 0;
        int scaled = Math.round(baseAmplitude * scale);
        if (scaled < 1) return 1;
        return Math.min(255, scaled);
    }

    static long scaleOnDuration(long baseMs, float scale) {
        if (baseMs <= 0L) return 0L;
        return Math.max(6L, Math.round(baseMs * scale));
    }

    /**
     * Pure helper returning a gentle waveform for the requested preset and scale.
     * Defaults unknown types to "light" (never "heavy").
     */
    static Waveform computeWaveform(String rawType, float rawScale) {
        final float scale = clampScale(rawScale);
        final String type = rawType == null ? "light" : rawType.trim().toLowerCase();

        switch (type) {
            case "medium":
                return new Waveform(
                    new long[] { 0L, scaleOnDuration(40L, scale) },
                    new int[] { 0, scaleAmplitude(180, scale) }
                );
            case "success":
                return new Waveform(
                    new long[] {
                        0L,
                        scaleOnDuration(35L, scale),
                        45L,
                        scaleOnDuration(25L, scale),
                    },
                    new int[] {
                        0,
                        scaleAmplitude(240, scale),
                        0,
                        scaleAmplitude(180, scale),
                    }
                );
            case "warning":
                // Replaces @capacitor/haptics WARNING (210ms @ continuous 255 amplitude)
                // with a soft double-tap and explicit silence gap.
                return new Waveform(
                    new long[] {
                        0L,
                        scaleOnDuration(40L, scale),
                        35L,
                        scaleOnDuration(30L, scale),
                    },
                    new int[] {
                        0,
                        scaleAmplitude(225, scale),
                        0,
                        scaleAmplitude(188, scale),
                    }
                );
            case "error":
                return new Waveform(
                    new long[] {
                        0L,
                        scaleOnDuration(45L, scale),
                        35L,
                        scaleOnDuration(35L, scale),
                    },
                    new int[] {
                        0,
                        scaleAmplitude(250, scale),
                        0,
                        scaleAmplitude(212, scale),
                    }
                );
            case "light":
            default:
                return new Waveform(
                    new long[] { 0L, scaleOnDuration(35L, scale) },
                    new int[] { 0, scaleAmplitude(110, scale) }
                );
        }
    }

    @SuppressWarnings("deprecation")
    private Vibrator getVibrator(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager vm =
                (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return vm != null ? vm.getDefaultVibrator() : null;
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @PluginMethod
    public void pulse(PluginCall call) {
        final String type = call.getString("type", "light");
        final float rawScale = call.getFloat("scale", DEFAULT_SCALE);
        final Waveform wf = computeWaveform(type, rawScale);

        Context context = getContext();
        if (context == null) {
            call.resolve();
            return;
        }

        try {
            Vibrator vibrator = getVibrator(context);
            if (vibrator == null || !vibrator.hasVibrator()) {
                call.resolve();
                return;
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (vibrator.hasAmplitudeControl()) {
                    vibrator.vibrate(VibrationEffect.createWaveform(wf.timings, wf.amplitudes, -1));
                } else {
                    long totalOnMs = 0L;
                    for (int i = 1; i < wf.timings.length; i += 2) {
                        totalOnMs += wf.timings[i];
                    }
                    vibrator.vibrate(
                        VibrationEffect.createOneShot(
                            Math.max(6L, Math.min(20L, totalOnMs / 2L)),
                            VibrationEffect.DEFAULT_AMPLITUDE
                        )
                    );
                }
            } else {
                vibrateLegacy(vibrator, wf.timings);
            }
        } catch (Exception ignored) {
            // Safely ignore missing permission / restricted OEM vibrator errors
        }

        call.resolve();
    }

    @SuppressWarnings("deprecation")
    private void vibrateLegacy(Vibrator vibrator, long[] timings) {
        vibrator.vibrate(timings, -1);
    }
}
