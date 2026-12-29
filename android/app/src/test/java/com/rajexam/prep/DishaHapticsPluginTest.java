package com.rajexam.prep;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import org.junit.Test;

public class DishaHapticsPluginTest {

    @Test
    public void defaultScaleLightPresetIsSoftAndShort() {
        DishaHapticsPlugin.Waveform wf = DishaHapticsPlugin.computeWaveform("light", DishaHapticsPlugin.DEFAULT_SCALE);
        assertEquals(2, wf.timings.length);
        assertEquals(0L, wf.timings[0]);
        assertEquals(14L, wf.timings[1]);
        assertEquals(0, wf.amplitudes[0]);
        assertEquals(44, wf.amplitudes[1]);
    }

    @Test
    public void warningPresetHasExplicitSilenceGapAndReducedAmplitude() {
        DishaHapticsPlugin.Waveform wf = DishaHapticsPlugin.computeWaveform("warning", DishaHapticsPlugin.DEFAULT_SCALE);
        assertEquals(4, wf.timings.length);
        assertEquals(0, wf.amplitudes[0]);
        assertEquals(0, wf.amplitudes[2]); // clear silence gap between soft taps
        assertTrue("first pulse amplitude should be <= 100", wf.amplitudes[1] <= 100);
        assertTrue("second pulse amplitude should be <= 100", wf.amplitudes[3] <= 100);
        long onMs = wf.timings[1] + wf.timings[3];
        assertTrue("total warning motor-on time should be <= 30ms (vs 210ms old)", onMs <= 30L);
    }

    @Test
    public void successPresetScalesDownCleanly() {
        DishaHapticsPlugin.Waveform wf = DishaHapticsPlugin.computeWaveform("success", DishaHapticsPlugin.DEFAULT_SCALE);
        assertEquals(4, wf.timings.length);
        assertEquals(14L, wf.timings[1]);
        assertEquals(10L, wf.timings[3]);
        assertEquals(0, wf.amplitudes[2]);
        assertEquals(96, wf.amplitudes[1]);
        assertEquals(72, wf.amplitudes[3]);
    }

    @Test
    public void unknownPresetFallsBackToLight() {
        DishaHapticsPlugin.Waveform light = DishaHapticsPlugin.computeWaveform("light", DishaHapticsPlugin.DEFAULT_SCALE);
        DishaHapticsPlugin.Waveform unknown = DishaHapticsPlugin.computeWaveform("heavy", DishaHapticsPlugin.DEFAULT_SCALE);
        assertEquals(light.timings[1], unknown.timings[1]);
        assertEquals(light.amplitudes[1], unknown.amplitudes[1]);
    }

    @Test
    public void clampScaleHandlesInvalidAndOutOfRangeValues() {
        assertEquals(DishaHapticsPlugin.DEFAULT_SCALE, DishaHapticsPlugin.clampScale(Float.NaN), 0.001f);
        assertEquals(DishaHapticsPlugin.DEFAULT_SCALE, DishaHapticsPlugin.clampScale(Float.POSITIVE_INFINITY), 0.001f);
        assertEquals(DishaHapticsPlugin.MIN_SCALE, DishaHapticsPlugin.clampScale(-2.0f), 0.001f);
        assertEquals(DishaHapticsPlugin.MAX_SCALE, DishaHapticsPlugin.clampScale(5.0f), 0.001f);
    }
}
