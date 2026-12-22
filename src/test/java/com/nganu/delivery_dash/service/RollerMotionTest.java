package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.repository.SensorLogRepository.RpmSample;
import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;

class RollerMotionTest {
    private final RollerMotion motion = new RollerMotion(23.2, 2.086, 10);
    private final LocalDateTime t = LocalDateTime.of(2026, 1, 1, 12, 0);
    private final RpmSample first = new RpmSample(1L, t, 1392.0);

    @Test
    void integratesUnevenIntervalsAndStopsAtZero() {
        var second = new RpmSample(2L, t.plusNanos(500_000_000), 2784.0);
        var stop = new RpmSample(3L, t.plusSeconds(3), 0.0);
        var resume = new RpmSample(4L, t.plusSeconds(10), 2320.0);
        assertEquals(5.5 * 2.086, motion.metersBetween(first, second)
                + motion.metersBetween(second, stop) + motion.metersBetween(stop, resume), 1e-9);
        assertEquals(12.516, motion.speedKmh(resume.rpm()), 1e-9);
    }

    @Test
    void skipsMissingDuplicateAndDisconnectedIntervals() {
        assertEquals(0, motion.metersBetween(null, first));
        assertEquals(0, motion.metersBetween(first, first));
        assertEquals(0, motion.metersBetween(first, new RpmSample(2L, t.plusMinutes(10), 0.0)));
        assertEquals(20.86, motion.metersBetween(first, new RpmSample(2L, t.plusSeconds(10), 0.0)), 1e-9);
    }

    @Test
    void usesCalibrationForSpeedAndIntensity() {
        var custom = new RollerMotion(20, 2, 5);
        assertEquals(7.2, custom.speedKmh(1200), 1e-9);
        assertEquals(2200, custom.highRpmThreshold());
        assertEquals(5.0, CalorieService.metFromRpm(custom.wheelRpm(1200.0)));
        assertThrows(IllegalArgumentException.class, () -> new RollerMotion(0, 2, 5));
    }
}
