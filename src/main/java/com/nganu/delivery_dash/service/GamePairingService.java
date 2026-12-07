package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.response.PairResponse;
import com.nganu.delivery_dash.dto.response.PairingCodeResponse;
import com.nganu.delivery_dash.dto.response.PairingStatusResponse;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.TokenService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * "Mesin tiket" untuk menghubungkan website ke game Unity.
 *
 * Alur:
 *  - User login di web lalu meminta kode sekali pakai (TTL pendek, terikat userId).
 *  - Game menukar kode tersebut menjadi token GAME yang terikat ke satu sesi.
 *
 * Kode disimpan di memori (seperti RfidScanService), cukup untuk satu instance backend.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GamePairingService {

    public static final String PENDING = "PENDING";
    public static final String CLAIMED = "CLAIMED";
    public static final String EXPIRED = "EXPIRED";

    /** Tanpa karakter ambigu (0/O, 1/I/L). */
    private static final char[] ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789".toCharArray();

    private final UserRepository userRepository;
    private final SessionService sessionService;
    private final TokenService tokenService;
    private final SystemLogService systemLogService;

    @Value("${game.pairing.ttl-seconds:120}")
    private long ttlSeconds;

    @Value("${game.pairing.max-attempts:5}")
    private int maxAttempts;

    @Value("${game.pairing.code-length:6}")
    private int codeLength;

    private final SecureRandom random = new SecureRandom();
    private final Map<String, Entry> codes = new ConcurrentHashMap<>();
    private final Map<String, Deque<Instant>> failedAttempts = new ConcurrentHashMap<>();

    public synchronized PairingCodeResponse create(Long userId) {
        purgeExpired();

        // Satu kode aktif per user: kode lama otomatis dibatalkan.
        codes.entrySet().removeIf(e -> e.getValue().userId.equals(userId));

        String code = generateUniqueCode();
        Instant expiresAt = Instant.now().plusSeconds(ttlSeconds);
        codes.put(code, new Entry(userId, expiresAt));

        log.info("[game] kode pairing dibuat untuk user={} (berlaku {} detik)", userId, ttlSeconds);
        return PairingCodeResponse.builder()
                .code(code)
                .expiresAt(expiresAt)
                .ttlSeconds(ttlSeconds)
                .build();
    }

    public synchronized PairingStatusResponse status(Long userId, String rawCode) {
        String code = normalize(rawCode);
        Entry entry = codes.get(code);
        if (entry == null || !entry.userId.equals(userId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Kode pairing tidak ditemukan");
        }
        if (entry.claimed) {
            return PairingStatusResponse.builder()
                    .status(CLAIMED)
                    .sessionId(entry.sessionId)
                    .expiresAt(entry.expiresAt)
                    .build();
        }
        if (isExpired(entry)) {
            codes.remove(code);
            return PairingStatusResponse.builder()
                    .status(EXPIRED)
                    .expiresAt(entry.expiresAt)
                    .build();
        }
        return PairingStatusResponse.builder()
                .status(PENDING)
                .expiresAt(entry.expiresAt)
                .build();
    }

    public synchronized PairResponse claim(String rawCode, String clientIp) {
        ensureNotRateLimited(clientIp);

        String code = normalize(rawCode);
        if (code.isEmpty()) {
            recordFailure(clientIp);
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Kode pairing wajib diisi");
        }

        Entry entry = codes.get(code);
        if (entry == null) {
            recordFailure(clientIp);
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Kode pairing tidak dikenal");
        }
        if (entry.claimed) {
            recordFailure(clientIp);
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Kode pairing sudah dipakai");
        }
        if (isExpired(entry)) {
            codes.remove(code);
            recordFailure(clientIp);
            throw new ResponseStatusException(HttpStatus.GONE, "Kode pairing sudah kedaluwarsa");
        }

        User user = userRepository.findById(entry.userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Akun pengguna tidak ditemukan"));
        if (Boolean.FALSE.equals(user.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Akun pengguna tidak aktif");
        }

        // startSession bisa melempar 409 bila sepeda dipakai user lain.
        // Kode sengaja TIDAK dikonsumsi agar bisa dicoba lagi selama belum kedaluwarsa.
        SessionService.StartResult result = sessionService.startSession(user, "GAME");
        Session session = result.session();

        entry.claimed = true;
        entry.sessionId = session.getSessionId();
        clearFailures(clientIp);

        systemLogService.record(SystemLogService.GAME_SESSION,
                "Game terhubung via kode untuk user " + user.getUserId() + " (sesi " + session.getSessionId() + ")");

        return PairResponse.builder()
                .gameToken(tokenService.issueGame(user.getUserId(), session.getSessionId()))
                .sessionId(session.getSessionId())
                .userId(user.getUserId())
                .name(user.getName())
                .weightKg(user.getWeightKg())
                .heightCm(user.getHeightCm())
                .gender(user.getGender())
                .birthDate(user.getBirthDate())
                .resumed(result.resumed())
                .message(result.resumed()
                        ? "Sesi sudah aktif, game tersambung kembali"
                        : "Berhasil terhubung, sesi permainan dimulai")
                .build();
    }

    // ------------------------------------------------------------------ helper

    private String generateUniqueCode() {
        int length = Math.max(4, Math.min(codeLength, 10));
        for (int attempt = 0; attempt < 20; attempt++) {
            StringBuilder sb = new StringBuilder(length);
            for (int i = 0; i < length; i++) {
                sb.append(ALPHABET[random.nextInt(ALPHABET.length)]);
            }
            String code = sb.toString();
            if (!codes.containsKey(code)) {
                return code;
            }
        }
        throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                "Tidak bisa membuat kode pairing, coba lagi");
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        Iterator<Map.Entry<String, Entry>> it = codes.entrySet().iterator();
        while (it.hasNext()) {
            Entry entry = it.next().getValue();
            if (!entry.claimed && entry.expiresAt.isBefore(now)) {
                it.remove();
            }
        }
    }

    private boolean isExpired(Entry entry) {
        return !entry.expiresAt.isAfter(Instant.now());
    }

    private void ensureNotRateLimited(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return;
        }
        Deque<Instant> attempts = failedAttempts.get(clientIp);
        if (attempts == null) {
            return;
        }
        Instant cutoff = Instant.now().minusSeconds(60);
        while (!attempts.isEmpty() && attempts.peekFirst().isBefore(cutoff)) {
            attempts.pollFirst();
        }
        if (attempts.size() >= maxAttempts) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Terlalu banyak percobaan kode. Coba lagi sebentar.");
        }
    }

    private void recordFailure(String clientIp) {
        if (clientIp == null || clientIp.isBlank()) {
            return;
        }
        failedAttempts.computeIfAbsent(clientIp, k -> new ArrayDeque<>()).addLast(Instant.now());
    }

    private void clearFailures(String clientIp) {
        if (clientIp != null) {
            failedAttempts.remove(clientIp);
        }
    }

    private static String normalize(String rawCode) {
        if (rawCode == null) {
            return "";
        }
        return rawCode.trim().toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "");
    }

    private static final class Entry {
        private final Long userId;
        private final Instant expiresAt;
        private boolean claimed;
        private Long sessionId;

        private Entry(Long userId, Instant expiresAt) {
            this.userId = userId;
            this.expiresAt = expiresAt;
        }
    }
}
