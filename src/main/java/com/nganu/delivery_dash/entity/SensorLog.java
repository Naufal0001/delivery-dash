package com.nganu.delivery_dash.entity;

import jakarta.persistence.*;
import lombok.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "sensor_logs", indexes = {
        @Index(name = "idx_sensor_logs_recorded_at", columnList = "recorded_at"),
        @Index(name = "idx_sensor_logs_session_recorded", columnList = "session_id, recorded_at"),
        @Index(name = "idx_sensor_session_log", columnList = "session_id, log_id")
})
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class SensorLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long logId; // Menggunakan Long (BIGINT) karena datanya akan sangat banyak

    // Relasi Many-to-One: Opsional (null jika data berasal dari import historis di luar sesi)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "session_id", nullable = true)
    private Session session;

    // Pemilik data (diisi langsung dari sesi aktif atau user_email saat import)
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id")
    private User user;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String deviceId = "ESP32-BIKE-01";

    @Column(nullable = false, length = 20)
    @Builder.Default
    private String dataSource = "LIVE"; // LIVE | IMPORT

    @Column(name = "recorded_at", nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime recordedAt = LocalDateTime.now();

    private Integer bpm;

    // Latest pulse for Keytel, separate from the window maximum. Zero clears a prior pulse.
    private Integer lastBpm;

    private Double rpm;

    // Distinguish explicit signal loss from a packet sent by another sensor.
    private Boolean rpmUnavailable;

    private Double weightKg;

    @Column(nullable = false)
    @Builder.Default
    private Boolean isValid = true;
}
