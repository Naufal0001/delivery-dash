package com.nganu.delivery_dash.dto.response;

import com.nganu.delivery_dash.entity.Session;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

/** Ringkasan satu sesi untuk dashboard (riwayat, sesi aktif, admin). User harus sudah ter-fetch. */
@Data
@Builder
public class SessionSummaryResponse {
    private Long sessionId;
    private Long userId;
    private String userName;
    private String status;
    private LocalDateTime startTime;
    private LocalDateTime endTime;
    private Integer durationSec;
    private Double distanceM;
    private Double weightKg;
    private Double avgBpm;
    private Integer maxBpm;
    private Double avgRpm;
    private Double maxRpm;
    private Double avgWeightKg;
    private Double maxWeightKg;
    private Double caloriesKcal;
    private Integer totalScore;

    public static SessionSummaryResponse from(Session s) {
        return SessionSummaryResponse.builder()
                .sessionId(s.getSessionId())
                .userId(s.getUser() != null ? s.getUser().getUserId() : null)
                .userName(s.getUser() != null ? s.getUser().getName() : null)
                .status(s.getStatus())
                .startTime(s.getStartTime())
                .endTime(s.getEndTime())
                .durationSec(s.getDurationSec())
                .distanceM(s.getDistanceM())
                .weightKg(s.getWeightKg())
                .avgBpm(s.getAvgBpm())
                .maxBpm(s.getMaxBpm())
                .avgRpm(s.getAvgRpm())
                .maxRpm(s.getMaxRpm())
                .avgWeightKg(s.getAvgWeightKg())
                .maxWeightKg(s.getMaxWeightKg())
                .caloriesKcal(s.getCaloriesKcal())
                .totalScore(s.getTotalScore())
                .build();
    }
}
