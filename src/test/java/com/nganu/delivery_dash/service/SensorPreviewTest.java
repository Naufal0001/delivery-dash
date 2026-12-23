package com.nganu.delivery_dash.service;

import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.assertThat;

class SensorPreviewTest {
    private final SensorPreview scale = new SensorPreview(new RollerMotion(23.2, 2.086, 10));
    private final LocalDateTime base = LocalDateTime.of(2026, 1, 1, 12, 0);

    private LocalDateTime at(int ms) {
        return base.plusNanos(ms * 1_000_000L);
    }

    private void readings(int firstMs, int count, int intervalMs, double kg) {
        for (int i = 0; i < count; i++) {
            scale.observeWeight(at(firstMs + i * intervalMs), kg, "scale");
        }
    }

    @Test
    void requiresBothSampleCountAndOneSecondAtFiftyMilliseconds() {
        readings(0, 20, 50, 71.0);
        assertThat(scale.startingWeight(1L, at(1500))).isNull();
        readings(1000, 1, 50, 71.2);
        assertThat(scale.startingWeight(1L, at(1000))).isEqualTo(71.0);
        assertThat(scale.startingWeight(1L, at(3000))).isEqualTo(71.0);
        assertThat(scale.startingWeight(1L, at(3001))).isNull();
    }

    @Test
    void twentyReadingsCanSpanExactlyOneSecondAndUseBothMiddleValues() {
        readings(0, 10, 50, 70.0);
        readings(500, 9, 50, 70.5);
        assertThat(scale.startingWeight(1L, at(1000))).isNull();
        readings(1000, 1, 50, 70.5);
        assertThat(scale.startingWeight(1L, at(1000))).isEqualTo(70.25);
    }

    @Test
    void nineteenSlowReadingsAndBurstsAreInsufficient() {
        readings(0, 19, 100, 80.0);
        assertThat(scale.startingWeight(1L, at(1800))).isNull();
        readings(4000, 25, 0, 80.0);
        assertThat(scale.startingWeight(1L, at(4000))).isNull();
    }

    @Test
    void oneLatePacketCannotTurnAnInterruptedBurstIntoAStableSecond() {
        readings(0, 19, 50, 80.0);
        readings(2400, 1, 50, 80.0);
        assertThat(scale.startingWeight(1L, at(2400))).isNull();
        readings(2450, 20, 50, 80.0);
        assertThat(scale.startingWeight(1L, at(3400))).isEqualTo(80.0);
    }

    @Test
    void packetArrivingJustAfterSessionStartCannotChangeEarlierWeight() {
        readings(0, 21, 50, 70.0);
        scale.observeWeight(at(1001), 85.0, "other");
        assertThat(scale.startingWeight(1L, at(1000))).isEqualTo(70.0);
        assertThat(scale.startingWeight(1L, at(1001))).isNull();
    }

    @Test
    void rejectsJustUnderOneSecondAndJustOverHalfAKilo() {
        readings(0, 19, 50, 63.501);
        readings(999, 1, 50, 64.001);
        assertThat(scale.startingWeight(1L, at(999))).isNull();
        readings(1000, 1, 50, 64.002);
        assertThat(scale.startingWeight(1L, at(1000))).isNull();
    }

    @Test
    void distinguishesGapBoundaryFromAgeOfNewestReading() {
        readings(0, 19, 50, 76.0);
        readings(1150, 1, 50, 76.0);
        assertThat(scale.startingWeight(1L, at(3150))).isEqualTo(76.0);
        readings(1401, 1, 50, 76.0);
        assertThat(scale.startingWeight(1L, at(1401))).isNull();
    }

    @Test
    void fasterSensorIncludesEveryReadingInTheLastSecond() {
        readings(0, 1, 25, 70.501);
        readings(25, 40, 25, 70.0);
        assertThat(scale.startingWeight(1L, at(1000))).isNull();
        readings(1025, 1, 25, 70.0);
        assertThat(scale.startingWeight(1L, at(1025))).isEqualTo(70.0);
        scale.observeWeight(at(1050), null, "scale");
        readings(1100, 20, 50, 70.0);
        assertThat(scale.startingWeight(1L, at(2050))).isNull();
        readings(2100, 1, 50, 70.0);
        assertThat(scale.startingWeight(1L, at(2100))).isEqualTo(70.0);
    }

    @Test
    void samplesDoNotCrossRidersSessionsOrDevices() {
        scale.read("USER:1", base);
        readings(0, 21, 50, 74.0);
        assertThat(scale.startingWeight(1L, at(1000))).isEqualTo(74.0);
        assertThat(scale.startingWeight(2L, at(1000))).isNull();
        scale.observeWeight(at(1050), 74.0, "other");
        assertThat(scale.startingWeight(1L, at(1050))).isNull();
        scale.readSession(1L, at(1100), at(1100));
        readings(1200, 21, 50, 74.0);
        assertThat(scale.startingWeight(2L, at(2200))).isNull();
        scale.sessionEnded(1L, at(2200));
        readings(1200, 20, 50, 74.0);
        readings(2250, 2, 50, 74.0);
        assertThat(scale.startingWeight(2L, at(2300))).isNull();
    }

    @Test
    void ignoresOutOfOrderPacketsAndRejectsInvalidWeights() {
        readings(0, 21, 50, 20.0);
        scale.observeWeight(at(900), 75.0, "scale");
        assertThat(scale.startingWeight(1L, at(1000))).isEqualTo(20.0);
        scale.observeWeight(at(1050), 19.999, "scale");
        assertThat(scale.startingWeight(1L, at(1050))).isNull();
    }

    @Test
    void expiresEachSensorAndClearsReadingsOnViewerChange() {
        var preview = new SensorPreview(new RollerMotion(23.2, 2.086, 10));
        var start = LocalDateTime.now();
        preview.read("USER:1", start);
        preview.accept(null, start, true, 80, true, 0.0, true, 70.0);
        assertThat(preview.read("USER:1", start.plusSeconds(5)).status()).isEqualTo("ready");
        preview.accept(null, start.plusSeconds(6), false, null, true, 120.0, false, null);
        var partial = preview.read("USER:1", start.plusSeconds(10));
        assertThat(partial.status()).isEqualTo("waiting");
        assertThat(partial.bpm()).isNull();
        assertThat(partial.rpm()).isEqualTo(120.0);
        assertThat(preview.read("USER:1", start.plusSeconds(16)).status()).isEqualTo("offline");
        preview.accept(null, start.plusSeconds(24), true, 90, false, null, false, null);
        assertThat(preview.read("USER:2", start.plusSeconds(26)).bpm()).isNull();
    }
}
