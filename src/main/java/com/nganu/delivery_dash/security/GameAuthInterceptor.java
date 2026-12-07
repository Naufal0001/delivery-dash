package com.nganu.delivery_dash.security;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;

/**
 * Mewajibkan token GAME (hasil pairing / login RFID Unity) untuk endpoint
 * /api/game/session/**. Token dashboard (USER/ADMIN) tidak berlaku di sini.
 */
@Component
@RequiredArgsConstructor
public class GameAuthInterceptor implements HandlerInterceptor {

    private final TokenService tokenService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7).trim() : null;

        AuthPrincipal principal = tokenService.verify(token)
                .filter(AuthPrincipal::isGame)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Token game tidak valid atau kedaluwarsa. Hubungkan ulang dari dashboard."));

        request.setAttribute(AuthPrincipal.REQUEST_ATTRIBUTE, principal);
        return true;
    }
}
