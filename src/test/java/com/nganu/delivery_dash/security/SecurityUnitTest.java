package com.nganu.delivery_dash.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class SecurityUnitTest {

    private final TokenService tokens = new TokenService("unit-test-secret-yang-panjang-sekali-123456", 1);
    private final PasswordService passwords = new PasswordService();

    @Test
    void tokenRoundTrip() {
        String t = tokens.issue(7L, "USER");
        assertThat(tokens.verify(t)).contains(new AuthPrincipal(7L, "USER"));
    }

    @Test
    void gameTokenCarriesItsSession() {
        String gameToken = tokens.issueGame(9L, 42L);
        assertThat(tokens.verify(gameToken)).contains(new AuthPrincipal(9L, "GAME", 42L));
    }

    @Test
    void tamperedOrForeignTokenIsRejected() {
        String t = tokens.issue(7L, "USER");
        // Ganti payload jadi ADMIN tanpa mengubah tanda tangan
        String forged = java.util.Base64.getUrlEncoder().withoutPadding()
                .encodeToString("{\"sub\":7,\"role\":\"ADMIN\",\"exp\":9999999999}".getBytes())
                + t.substring(t.indexOf('.'));
        assertThat(tokens.verify(forged)).isEmpty();

        TokenService other = new TokenService("secret-lain-yang-juga-panjang-sekali-987654", 1);
        assertThat(other.verify(t)).isEmpty();
        assertThat(tokens.verify("sampah")).isEmpty();
        assertThat(tokens.verify(null)).isEmpty();
    }

    @Test
    void expiredTokenIsRejected() {
        TokenService zeroTtl = new TokenService("unit-test-secret-yang-panjang-sekali-123456", 0);
        assertThat(zeroTtl.verify(zeroTtl.issue(1L, "USER"))).isEmpty();
    }

    @Test
    void bcryptAndLegacyPlaintext() {
        String hash = passwords.hash("rahasia");
        assertThat(passwords.isHashed(hash)).isTrue();
        assertThat(passwords.matches("rahasia", hash)).isTrue();
        assertThat(passwords.matches("salah", hash)).isFalse();
        // data lama plain-text tetap bisa login (lalu di-upgrade oleh AuthService)
        assertThat(passwords.isHashed("ogi123")).isFalse();
        assertThat(passwords.matches("ogi123", "ogi123")).isTrue();
    }
}
