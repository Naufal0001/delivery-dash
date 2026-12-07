package com.nganu.delivery_dash.security;

import jakarta.annotation.PostConstruct;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.Optional;

/**
 * Token login sederhana bertanda tangan HMAC-SHA256 (format: payload.signature, base64url).
 * Payload: {"sub":<id>,"role":"USER|ADMIN","exp":<epoch detik>}.
 *
 * Stateless: server tidak menyimpan token, cukup memverifikasi tanda tangan & masa berlaku.
 */
@Slf4j
@Service
public class TokenService {

    static final String DEV_SECRET = "dev-only-secret-ganti-lewat-env-APP_AUTH_SECRET";

    private static final Base64.Encoder B64 = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder B64D = Base64.getUrlDecoder();

    private final JsonParser jsonParser = JsonParserFactory.getJsonParser();

    @Value("${app.auth.secret:" + DEV_SECRET + "}")
    private String secret;

    @Value("${app.auth.token-ttl-hours:12}")
    private long ttlHours;

    @Value("${game.token-ttl-hours:6}")
    private long gameTtlHours;

    private SecretKeySpec key;

    public TokenService() {
    }

    /** Konstruktor untuk unit test. */
    TokenService(String secret, long ttlHours) {
        this.secret = secret;
        this.ttlHours = ttlHours;
        this.gameTtlHours = ttlHours;
        init();
    }

    @PostConstruct
    void init() {
        if (secret == null || secret.length() < 32) {
            throw new IllegalStateException("app.auth.secret minimal 32 karakter");
        }
        if (DEV_SECRET.equals(secret)) {
            log.warn("[auth] memakai secret token bawaan development. Set APP_AUTH_SECRET untuk produksi!");
        }
        key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
    }

    public String issue(Long id, String role) {
        long exp = Instant.now().plusSeconds(ttlHours * 3600).getEpochSecond();
        String payload = "{\"sub\":" + id + ",\"role\":\"" + role + "\",\"exp\":" + exp + "}";
        String body = B64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return body + "." + B64.encodeToString(sign(body));
    }

    /**
     * Token khusus klien game (Unity). Terikat ke satu sesi (claim "sid") agar
     * tidak bisa dipakai mengakhiri/membaca sesi lain, dan tidak berlaku untuk dashboard web.
     */
    public String issueGame(Long userId, Long sessionId) {
        if (sessionId == null) {
            throw new IllegalArgumentException("sessionId wajib untuk token game");
        }
        long exp = Instant.now().plusSeconds(gameTtlHours * 3600).getEpochSecond();
        String payload = "{\"sub\":" + userId + ",\"role\":\"GAME\",\"sid\":" + sessionId
                + ",\"exp\":" + exp + "}";
        String body = B64.encodeToString(payload.getBytes(StandardCharsets.UTF_8));
        return body + "." + B64.encodeToString(sign(body));
    }

    public Optional<AuthPrincipal> verify(String token) {
        if (token == null) {
            return Optional.empty();
        }
        int dot = token.indexOf('.');
        if (dot <= 0 || dot != token.lastIndexOf('.')) {
            return Optional.empty();
        }
        String body = token.substring(0, dot);
        try {
            byte[] given = B64D.decode(token.substring(dot + 1));
            if (!MessageDigest.isEqual(sign(body), given)) {
                return Optional.empty();
            }
            Map<String, Object> claims = jsonParser.parseMap(new String(B64D.decode(body), StandardCharsets.UTF_8));
            long exp = ((Number) claims.get("exp")).longValue();
            if (Instant.now().getEpochSecond() >= exp) {
                return Optional.empty();
            }
            Long id = ((Number) claims.get("sub")).longValue();
            String role = (String) claims.get("role");
            if (!"USER".equals(role) && !"ADMIN".equals(role) && !"GAME".equals(role)) {
                return Optional.empty();
            }
            Long sessionId = claims.get("sid") instanceof Number n ? n.longValue() : null;
            if ("GAME".equals(role) && sessionId == null) {
                return Optional.empty();
            }
            return Optional.of(new AuthPrincipal(id, role, sessionId));
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    private byte[] sign(String body) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(key);
            return mac.doFinal(body.getBytes(StandardCharsets.UTF_8));
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC tidak tersedia", e);
        }
    }
}
