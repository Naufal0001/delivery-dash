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
 * Mewajibkan header "Authorization: Bearer <token>" untuk endpoint web dashboard.
 * Path /api/admin/** hanya untuk role ADMIN.
 * Error dilempar sebagai ResponseStatusException agar formatnya sama (GlobalExceptionHandler).
 */
@Component
@RequiredArgsConstructor
public class AuthInterceptor implements HandlerInterceptor {

    private final TokenService tokenService;

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true; // preflight CORS
        }
        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        String token = header != null && header.startsWith("Bearer ") ? header.substring(7).trim() : null;

        AuthPrincipal principal = tokenService.verify(token)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                        "Sesi login tidak valid atau kedaluwarsa. Silakan login ulang."));

        // Token GAME tidak boleh dipakai untuk endpoint dashboard.
        if (!principal.isUser() && !principal.isAdmin()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED,
                    "Token game tidak berlaku untuk dashboard. Silakan login ulang.");
        }

        String uri = request.getRequestURI();
        boolean adminOnly = uri.startsWith("/api/admin/")
                || uri.startsWith("/api/iot/control/")
                || uri.equals("/api/iot/control")
                || uri.equals("/api/iot/data/import")
                || uri.equals("/api/iot/data/template");
        if (adminOnly && !principal.isAdmin()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya admin yang boleh mengakses");
        }
        request.setAttribute(AuthPrincipal.REQUEST_ATTRIBUTE, principal);
        return true;
    }
}
