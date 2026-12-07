package com.nganu.delivery_dash.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class AuthResponse {
    private Long userId;
    private String name;
    private Long sessionId;
    // Token GAME (role GAME) terikat ke sessionId, wajib untuk /api/game/session/**.
    private String gameToken;
    private String message;
}