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
    private boolean resumed;
    private Double weightKg;
    private Integer maxHr;
    private String message;
}