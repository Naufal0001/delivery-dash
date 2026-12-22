package com.nganu.delivery_dash.service;

import org.junit.jupiter.api.Test;
import java.time.LocalDateTime;
import static org.assertj.core.api.Assertions.assertThat;

class SensorPreviewTest {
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
