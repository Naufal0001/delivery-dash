package com.nganu.delivery_dash.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** Status listener tap RFID: PENDING, CONNECTED, WRONG_CARD, atau EXPIRED. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GameRfidStatusResponse {
    private String status;
    private Long sessionId;
    private String message;
    private Instant expiresAt;
}
