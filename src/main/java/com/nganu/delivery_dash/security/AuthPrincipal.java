package com.nganu.delivery_dash.security;

/**
 * Identitas pemanggil API yang sudah terverifikasi dari token.
 * Bisa ditulis langsung sebagai parameter method controller.
 */
public record AuthPrincipal(Long id, String role, Long sessionId) {

    public static final String REQUEST_ATTRIBUTE = AuthPrincipal.class.getName();

    /** Token web lama/tanpa sesi game. */
    public AuthPrincipal(Long id, String role) {
        this(id, role, null);
    }

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }

    public boolean isUser() {
        return "USER".equals(role);
    }

    public boolean isGame() {
        return "GAME".equals(role);
    }
}
