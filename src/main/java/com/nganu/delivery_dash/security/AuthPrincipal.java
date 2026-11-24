package com.nganu.delivery_dash.security;

/**
 * Identitas pemanggil API yang sudah terverifikasi dari token.
 * Bisa ditulis langsung sebagai parameter method controller.
 */
public record AuthPrincipal(Long id, String role) {

    public static final String REQUEST_ATTRIBUTE = AuthPrincipal.class.getName();

    public boolean isAdmin() {
        return "ADMIN".equals(role);
    }

    public boolean isUser() {
        return "USER".equals(role);
    }
}
