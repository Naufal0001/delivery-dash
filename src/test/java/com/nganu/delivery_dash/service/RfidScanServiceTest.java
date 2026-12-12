package com.nganu.delivery_dash.service;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class RfidScanServiceTest {

    private static final Instant T0 = Instant.parse("2026-01-01T00:00:00Z");

    @Test
    void recordsAndClaimsOnlyOnce() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(60, 3, clock);

        long scanId = service.record(" a1b2c3d4 ");

        assertThat(scanId).isPositive();
        assertThat(service.latestForLogin(0)).isPresent();
        assertThat(service.claim(scanId)).isPresent();
        assertThat(service.claim(scanId)).isEmpty();
        assertThat(service.latestForLogin(0)).isEmpty();
    }

    @Test
    void debouncesSameUidButStillAcceptsDifferentUid() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(60, 3, clock);

        long first = service.record("A1B2C3D4");

        assertThat(service.record("a1b2c3d4")).isEqualTo(-1);
        assertThat(service.record("DEADBEEF")).isPositive();
        assertThat(first).isPositive();
    }

    @Test
    void expiresAfterTtl() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(10, 0, clock);

        long scanId = service.record("A1B2C3D4");
        assertThat(service.latestForLogin(0)).isPresent();

        clock.advanceSeconds(11);

        assertThat(service.latestForLogin(0)).isEmpty();
        assertThat(service.claim(scanId)).isEmpty();
    }

    @Test
    void rejectsBlankAndTooLongUid() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(60, 0, clock);

        assertThat(service.record(null)).isEqualTo(-1);
        assertThat(service.record("   ")).isEqualTo(-1);
        assertThat(service.record("123456789012345678901")).isEqualTo(-1);
    }

    @Test
    void normalizesAndMasksUid() {
        assertThat(RfidScanService.normalize(" ab12cd ")).isEqualTo("AB12CD");
        assertThat(RfidScanService.normalize("")).isNull();
        assertThat(RfidScanService.mask("A1B2C3D4")).isEqualTo("A1B2****");
    }

    @Test
    void webAndGameClaimsAreIndependent() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(60, 3, 15, clock);

        long scanId = service.record("A1B2C3D4");

        assertThat(service.claim(scanId)).isPresent();
        assertThat(service.latestForLogin(0)).isEmpty();
        assertThat(service.latestForGame(0)).isPresent();
        assertThat(service.claimForGame(scanId)).isPresent();
        assertThat(service.claimForGame(scanId)).isEmpty();
        assertThat(service.latestForGame(0)).isEmpty();
    }

    @Test
    void gameTtlIsShorterThanWebTtl() {
        MutableClock clock = new MutableClock(T0);
        RfidScanService service = new RfidScanService(60, 0, 15, clock);

        long scanId = service.record("A1B2C3D4");
        assertThat(service.latestForGame(0)).isPresent();

        clock.advanceSeconds(16);

        assertThat(service.latestForGame(0)).isEmpty();
        assertThat(service.claimForGame(scanId)).isEmpty();
        assertThat(service.latestForLogin(0)).isPresent();
    }

    private static final class MutableClock extends Clock {
        private Instant instant;

        private MutableClock(Instant instant) {
            this.instant = instant;
        }

        private void advanceSeconds(long seconds) {
            instant = instant.plusSeconds(seconds);
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return instant;
        }
    }
}
