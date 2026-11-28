package com.nganu.delivery_dash.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "control_command_logs")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ControlCommandLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long commandId;

    @Column(nullable = false, length = 50)
    @Builder.Default
    private String deviceId = "ESP32-BIKE-01";

    @Column(nullable = false, length = 30)
    @Builder.Default
    private String actuator = "buzzer";

    @Column(nullable = false, length = 16)
    private String command; // ON | OFF

    @Column(nullable = false, length = 16)
    private String mode; // MANUAL | AUTO

    @Column(nullable = false, length = 100)
    private String triggerSource;

    @Column(length = 255)
    private String reason;

    @Column(nullable = false, length = 20)
    private String status; // PENDING | SENT | EXECUTED | FAILED

    @Column(length = 255)
    private String ackPayload;

    @Column(nullable = false, updatable = false)
    @Builder.Default
    private LocalDateTime createdAt = LocalDateTime.now();

    private LocalDateTime executedAt;
}
