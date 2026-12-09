package com.nganu.delivery_dash.service;

import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Menyimpan scan RFID terakhir di memori.
 * Dipakai oleh halaman login (claim sekali pakai) dan admin (mendaftarkan kartu).
 */
@Slf4j
@Service
public class RfidScanService {

    private static final int MAX_UID_LENGTH = 20;

    private final long ttlSeconds;
    private final long debounceSeconds;
    private final Clock clock;
    private final AtomicLong scanCounter = new AtomicLong();
    private Scan lastScan;

    @Autowired
    public RfidScanService(
            @Value("${rfid.scan.ttl-seconds:60}") long ttlSeconds,
            @Value("${rfid.scan.debounce-seconds:3}") long debounceSeconds) {
        this(ttlSeconds, debounceSeconds, Clock.systemUTC());
    }

    RfidScanService(long ttlSeconds, long debounceSeconds, Clock clock) {
        this.ttlSeconds = Math.max(1, ttlSeconds);
        this.debounceSeconds = Math.max(0, debounceSeconds);
        this.clock = clock;
    }

    /**
     * Rekam scan baru. UID yang sama dalam masa debounce diabaikan.
     *
     * @return scanId baru, atau -1 jika UID tidak valid / masih debounce.
     */
    public synchronized long record(String rawUid) {
        String uid = normalize(rawUid);
        if (uid == null) {
            log.warn("[rfid] UID ditolak: kosong atau lebih dari {} karakter", MAX_UID_LENGTH);
            return -1;
        }

        Instant now = Instant.now(clock);
        if (lastScan != null && lastScan.uid().equals(uid) && !isDebounceExpired(lastScan, now)) {
            log.debug("[rfid] UID {} diabaikan (debounce)", mask(uid));
            return -1;
        }

        long scanId = scanCounter.incrementAndGet();
        lastScan = new Scan(scanId, uid, now, false);
        log.info("[rfid] scan #{} diterima (uid={})", scanId, mask(uid));
        return scanId;
    }

    /** ID scan terakhir yang pernah direkam (0 jika belum ada). Dipakai sebagai baseline listener game. */
    public synchronized long currentScanId() {
        return lastScan == null ? 0 : lastScan.scanId();
    }

    /** Scan terbaru yang masih bisa dipakai login (belum di-claim dan belum kedaluwarsa). */
    public synchronized Optional<Scan> latestForLogin(long afterScanId) {
        if (lastScan == null || lastScan.scanId() <= afterScanId || lastScan.claimed()) {
            return Optional.empty();
        }
        if (isExpired(lastScan, Instant.now(clock))) {
            return Optional.empty();
        }
        return Optional.of(lastScan);
    }

    /** Scan terbaru untuk admin; scan yang sudah di-claim tetap ditampilkan agar bisa didaftarkan. */
    public synchronized Optional<Scan> latestForAdmin(long afterScanId) {
        if (lastScan == null || lastScan.scanId() <= afterScanId) {
            return Optional.empty();
        }
        if (isExpired(lastScan, Instant.now(clock))) {
            return Optional.empty();
        }
        return Optional.of(lastScan);
    }

    /** Ambil scan untuk login. Sekali pakai: claim kedua kalinya akan gagal. */
    public synchronized Optional<Scan> claim(long scanId) {
        if (lastScan == null || lastScan.scanId() != scanId || lastScan.claimed()) {
            return Optional.empty();
        }
        if (isExpired(lastScan, Instant.now(clock))) {
            return Optional.empty();
        }
        lastScan = new Scan(lastScan.scanId(), lastScan.uid(), lastScan.scannedAt(), true);
        return Optional.of(lastScan);
    }

    private boolean isExpired(Scan scan, Instant now) {
        return !scan.scannedAt().plusSeconds(ttlSeconds).isAfter(now);
    }

    private boolean isDebounceExpired(Scan scan, Instant now) {
        return !scan.scannedAt().plusSeconds(debounceSeconds).isAfter(now);
    }

    /** Normalisasi UID: trim + uppercase. Null jika kosong atau lebih dari 20 karakter. */
    public static String normalize(String rawUid) {
        if (rawUid == null) {
            return null;
        }
        String uid = rawUid.trim().toUpperCase(Locale.ROOT);
        if (uid.isEmpty() || uid.length() > MAX_UID_LENGTH) {
            return null;
        }
        return uid;
    }

    /** Samarkan UID untuk log/status publik, mis. A1B2****. */
    public static String mask(String uid) {
        if (uid == null || uid.isBlank()) {
            return "-";
        }
        if (uid.length() <= 4) {
            return "****";
        }
        return uid.substring(0, 4) + "****";
    }

    public record Scan(long scanId, String uid, Instant scannedAt, boolean claimed) {
    }
}
