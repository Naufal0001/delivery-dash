package com.nganu.delivery_dash.dto.response;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PairingStatusResponse {
    private String status; // PENDING | CLAIMED | EXPIRED
    private Long sessionId;
    private Instant expiresAt;
}
