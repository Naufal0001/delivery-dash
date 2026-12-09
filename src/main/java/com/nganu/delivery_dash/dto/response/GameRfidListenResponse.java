package com.nganu.delivery_dash.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** Listener tap RFID untuk menghubungkan web ke game. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class GameRfidListenResponse {
    private String listenId;
    private Instant expiresAt;
    private long ttlSeconds;
}
