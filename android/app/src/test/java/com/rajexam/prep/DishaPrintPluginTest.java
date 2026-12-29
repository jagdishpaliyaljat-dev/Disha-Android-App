package com.rajexam.prep;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.concurrent.atomic.AtomicInteger;
import org.junit.Test;

public class DishaPrintPluginTest {

    @Test
    public void unstartedJobDestroyedOnDestroyRequestedBlocksStart() {
        AtomicInteger destroyCount = new AtomicInteger(0);
        DishaPrintPlugin.PrintJobLifecycle lifecycle =
                new DishaPrintPlugin.PrintJobLifecycle(destroyCount::incrementAndGet);

        lifecycle.onDestroyRequested();

        assertEquals(1, destroyCount.get());
        assertFalse(lifecycle.markPrintStarted());
        assertFalse(lifecycle.shouldForwardToDelegate());
    }

    @Test
    public void startedJobSurvivesDestroyUntilOnFinish() {
        AtomicInteger destroyCount = new AtomicInteger(0);
        DishaPrintPlugin.PrintJobLifecycle lifecycle =
                new DishaPrintPlugin.PrintJobLifecycle(destroyCount::incrementAndGet);

        assertTrue(lifecycle.markPrintStarted());
        assertFalse(lifecycle.markPrintStarted());

        lifecycle.onDestroyRequested();

        assertEquals(0, destroyCount.get());
        assertTrue(lifecycle.shouldForwardToDelegate());

        lifecycle.onFinish();

        assertEquals(1, destroyCount.get());
        assertFalse(lifecycle.shouldForwardToDelegate());
        assertTrue(lifecycle.isFinished());
    }

    @Test
    public void multipleFinishCallsDestroyOnlyOnce() {
        AtomicInteger destroyCount = new AtomicInteger(0);
        DishaPrintPlugin.PrintJobLifecycle lifecycle =
                new DishaPrintPlugin.PrintJobLifecycle(destroyCount::incrementAndGet);

        assertTrue(lifecycle.markPrintStarted());
        lifecycle.onFinish();
        lifecycle.onFinish();
        lifecycle.forceDestroy();

        assertEquals(1, destroyCount.get());
    }

    @Test
    public void finishAfterUnstartedDestroyDoesNotDoubleDestroy() {
        AtomicInteger destroyCount = new AtomicInteger(0);
        DishaPrintPlugin.PrintJobLifecycle lifecycle =
                new DishaPrintPlugin.PrintJobLifecycle(destroyCount::incrementAndGet);

        lifecycle.onDestroyRequested();
        lifecycle.onFinish();

        assertEquals(1, destroyCount.get());
    }

    @Test
    public void overlappingJobsTrackLifecycleIndependently() {
        AtomicInteger destroyA = new AtomicInteger(0);
        AtomicInteger destroyB = new AtomicInteger(0);
        DishaPrintPlugin.PrintJobLifecycle jobA =
                new DishaPrintPlugin.PrintJobLifecycle(destroyA::incrementAndGet);
        DishaPrintPlugin.PrintJobLifecycle jobB =
                new DishaPrintPlugin.PrintJobLifecycle(destroyB::incrementAndGet);

        assertTrue(jobA.markPrintStarted());
        assertTrue(jobB.markPrintStarted());

        jobA.onFinish();

        assertEquals(1, destroyA.get());
        assertEquals(0, destroyB.get());
        assertTrue(jobB.shouldForwardToDelegate());

        jobB.onDestroyRequested();
        assertEquals(0, destroyB.get());

        jobB.onFinish();
        assertEquals(1, destroyB.get());
    }
}
