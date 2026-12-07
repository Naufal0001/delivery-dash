package com.nganu.delivery_dash.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.LocalDate;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PairResponse {
    // Token GAME (role GAME) yang terikat ke sessionId. Wajib dikirim sebagai
    // "Authorization: Bearer <gameToken>" ke endpoint /api/game/session/**.
    private String gameToken;
    private Long sessionId;
    private Long userId;
    private String name;
    private Double weightKg;
    private Double heightCm;
    private String gender;
    private LocalDate birthDate;
    private boolean resumed;
    private String message;
}
