package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.response.GameRfidListenResponse;
import com.nganu.delivery_dash.dto.response.GameRfidStatusResponse;
import com.nganu.delivery_dash.dto.response.PairResponse;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.TokenService;
import jakarta.annotation.PostConstruct;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HexFormat;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Menghubungkan web ke game lewat tap RFID (tanpa mengetik kode).
 *
 * Alur:
 *  - Web yang sudah login membuat "listener" singkat (listenId acak) yang terikat ke userId.
 *  - Saat kartu ditempel, web polling melihat scan baru, memverifikasi kartu milik user tersebut,
 *    lalu memulai sesi dan menyimpan PairResponse (gameToken) sebagai pending pair.
 *  - Unity (klien game) mengambil pending pair sekali pakai lewat endpoint device-pending.
 *
 * Scan tetap dikonsumsi lewat {@link RfidScanService#claim(long)} sehingga tidak bisa dipakai
 * dua kali oleh login web dan game. State disimpan di memori (satu instance backend).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class GameRfidPairingService {

    public static final String PENDING = "PENDING";
    public static final String CONNECTED = "CONNECTED";
    public static final String WRONG_CARD = "WRONG_CARD";
    public static final String EXPIRED = "EXPIRED";

    private static final String NOT_OWNER = "Kartu RFID tidak terdaftar atau bukan milik akun yang login.";

    private final RfidScanService rfidScanService;
    private final UserRepository userRepository;
    private final SessionService sessionService;
    private final TokenService tokenService;
    private final SystemLogService systemLogService;

    @Value("${game.rfid.listen-ttl-seconds:120}")
    private long listenTtlSeconds;

    @Value("${game.rfid.device-pending-ttl-seconds:60}")
    private long devicePendingTtlSeconds;

    @Value("${game.device.secret:}")
    private String deviceSecret;

    @Value("${game.pairing.max-attempts:5}")
    private int maxAttempts;

    private final SecureRandom random = new SecureRandom();
    private final Map<String, Listener> listeners = new ConcurrentHashMap<>();
    private final Map<String, Deque<Instant>> failedAttempts = new ConcurrentHashMap<>();
    private volatile PendingPair pendingPair;

    @PostConstruct
    void warnIfDeviceSecretMissing() {
        if (deviceSecret == null || deviceSecret.isBlank()) {
            log.warn("[game] GAME_DEVICE_SECRET kosong: endpoint device-pending terbuka. "
                    + "Set GAME_DEVICE_SECRET untuk produksi.");
        }
    }

    public synchronized GameRfidListenResponse createListener(Long userId) {
        purgeExpired();

        // Satu listener aktif per user: listener lama otomatis diganti.
        listeners.entrySet().removeIf(e -> e.getValue().userId.equals(userId));

        String listenId = randomHex(24);
        Instant expiresAt = Instant.now().plusSeconds(listenTtlSeconds);
        listeners.put(listenId, new Listener(userId, rfidScanService.currentScanId(), expiresAt));

        log.info("[game] listener RFID dibuat untuk user={} (berlaku {} detik)", userId, listenTtlSeconds);
        return GameRfidListenResponse.builder()
                .listenId(listenId)
                .expiresAt(expiresAt)
                .ttlSeconds(listenTtlSeconds)
                .build();
    }

    public synchronized GameRfidStatusResponse poll(Long userId, String rawListenId) {
        purgeExpired();

        String listenId = rawListenId == null ? "" : rawListenId.trim();
        Listener listener = listeners.get(listenId);
        if (listener == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Listener RFID tidak ditemukan");
        }
        if (!listener.userId.equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Listener RFID bukan milik akun ini");
        }
        if (isExpired(listener.expiresAt)) {
            listeners.remove(listenId);
            return status(EXPIRED, null, "Waktu tap RFID sudah habis. Mulai lagi.", listener.expiresAt);
        }
        if (CONNECTED.equals(listener.status)) {
            return status(CONNECTED, listener.sessionId, listener.message, listener.expiresAt);
        }

        Optional<RfidScanService.Scan> latest = rfidScanService.latestForLogin(listener.baselineScanId);
        if (latest.isEmpty()) {
            return status(PENDING, null, null, listener.expiresAt);
        }

        RfidScanService.Scan scan = latest.get();
        if (rfidScanService.claim(scan.scanId()).isEmpty()) {
            // Balapan dengan klien lain (login web / listener lain): coba lagi pada tap berikutnya.
            return status(PENDING, null, null, listener.expiresAt);
        }

        listener.baselineScanId = scan.scanId();
        User user = userRepository.findByRfidUid(scan.uid()).orElse(null);
        if (user == null || !user.getUserId().equals(userId)) {
            log.warn("[game] tap RFID ditolak untuk user={} (kartu tidak cocok)", userId);
            return status(WRONG_CARD, null, NOT_OWNER, listener.expiresAt);
        }

        SessionService.StartResult result = sessionService.startSession(user, "RFID");

        Session session = result.session();
        listener.status = CONNECTED;
        listener.sessionId = session.getSessionId();
        listener.message = result.resumed()
                ? "Sesi sudah aktif, game tersambung kembali"
                : "Berhasil terhubung, sesi permainan dimulai";

        pendingPair = new PendingPair(
                buildPairResponse(user, result),
                Instant.now().plusSeconds(devicePendingTtlSeconds));

        systemLogService.record(SystemLogService.GAME_SESSION,
                "Game terhubung via tap RFID untuk user " + userId + " (sesi " + session.getSessionId() + ")");
        log.info("[game] tap RFID user={} -> sesi {}", userId, session.getSessionId());

        return status(CONNECTED, session.getSessionId(), listener.message, listener.expiresAt);
    }

    /**
     * Unity mengambil token game sekali pakai setelah web berhasil tap RFID.
     * Kosong berarti belum ada (Unity tetap polling), token pending berlaku singkat.
     */
    public synchronized Optional<PairResponse> claimForDevice(String providedSecret, String clientIp) {
        purgeExpired();

        if (!secretMatches(providedSecret)) {
            recordFailure(clientIp);
            ensureNotRateLimited(clientIp);
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Device secret game salah");
        }

        PendingPair pair = pendingPair;
        if (pair == null || isExpired(pair.expiresAt)) {
            pendingPair = null;
            return Optional.empty();
        }
        pendingPair = null;
        clearFailures(clientIp);
        return Optional.of(pair.response);
    }

    // ------------------------------------------------------------------ helper

    private PairResponse buildPairResponse(User user, SessionService.StartResult result) {
        Session session = result.session();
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

    private static GameRfidStatusResponse status(String status, Long sessionId, String message, Instant expiresAt) {
        return GameRfidStatusResponse.builder()
                .status(status)
                .sessionId(sessionId)
                .message(message)
                .expiresAt(expiresAt)
                .build();
    }

    private void purgeExpired() {
        Instant now = Instant.now();
        listeners.entrySet().removeIf(e -> isExpired(e.getValue().expiresAt));
        PendingPair pair = pendingPair;
        if (pair != null && isExpired(pair.expiresAt)) {
            pendingPair = null;
        }
    }

    private static boolean isExpired(Instant expiresAt) {
        return !expiresAt.isAfter(Instant.now());
    }

    private String randomHex(int bytes) {
        byte[] buf = new byte[bytes];
        random.nextBytes(buf);
        return HexFormat.of().formatHex(buf).toUpperCase(Locale.ROOT);
    }

    private boolean secretMatches(String provided) {
        if (deviceSecret == null || deviceSecret.isBlank()) {
            return true;
        }
        if (provided == null) {
            return false;
        }
        return MessageDigest.isEqual(
                deviceSecret.getBytes(StandardCharsets.UTF_8),
                provided.getBytes(StandardCharsets.UTF_8));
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
                    "Terlalu banyak percobaan. Coba lagi sebentar.");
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

    private static final class Listener {
        private final Long userId;
        private long baselineScanId;
        private final Instant expiresAt;
        private String status = PENDING;
        private Long sessionId;
        private String message;

        private Listener(Long userId, long baselineScanId, Instant expiresAt) {
            this.userId = userId;
            this.baselineScanId = baselineScanId;
            this.expiresAt = expiresAt;
        }
    }

    private static final class PendingPair {
        private final PairResponse response;
        private final Instant expiresAt;

        private PendingPair(PairResponse response, Instant expiresAt) {
            this.response = response;
            this.expiresAt = expiresAt;
        }
    }
}
