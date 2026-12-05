package com.nganu.delivery_dash.entity;

import jakarta.persistence.*;
import lombok.*;

import java.time.LocalDateTime;

@Entity
@Table(name = "control_settings")
@Data
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ControlSetting {

    @Id
    private Long id;

    @Column(nullable = false, length = 16)
    @Builder.Default
    private String automationMode = "AUTO"; // AUTO | MANUAL

    @Column(nullable = false, length = 8)
    @Builder.Default
    private String buzzerState = "OFF"; // ON | OFF

    @Column(nullable = false)
    @Builder.Default
    private Integer bpmThreshold = 170;

    @Column(nullable = false)
    @Builder.Default
    private Boolean useUserMaxHr = false;

    @Column(nullable = false)
    @Builder.Default
    private Boolean autoOffBelowThreshold = true;

    @Column(nullable = false)
    @Builder.Default
    private Double maxWeightKg = 120.0;

    @Column(nullable = false)
    @Builder.Default
    private LocalDateTime updatedAt = LocalDateTime.now();

    @Column(length = 100)
    private String updatedBy;
}
