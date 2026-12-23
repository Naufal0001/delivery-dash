package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.SensorLog;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.mqtt.MqttPayloadParser;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.beans.factory.ObjectProvider;
import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;

@Slf4j
@Service
@RequiredArgsConstructor
public class TelemetryService {

    private final ObjectProvider<SessionService> sessionService;
    private final SensorLogRepository sensorLogRepository;
    private final SessionRepository sessionRepository;
    private final ControlService controlService;
    private final SensorPreview preview;
    private final EntityManager entityManager;
    private final Clock clock;

    @Value("${telemetry.persist.min-interval-ms:2000}")
    private long minIntervalMs;

    @Value("${telemetry.cache.session-ttl-ms:1000}")
    private long sessionCacheTtlMs;

    private final Map<Long, WindowState> windows = new ConcurrentHashMap<>();
    private final Object windowLock = new Object();
    private volatile CachedSession cachedSession;

    private record ActiveSession(Long sessionId, Long userId, LocalDateTime startTime) {}

    private record CachedSession(ActiveSession session, long expiresAtMs) {}

    private record WindowSnapshot(Long sessionId, Long userId, String deviceId, boolean sawValid,
                                  Integer maxBpm, Integer lastBpm, Double lastRpm, Double lastWeight,
                                  LocalDateTime recordedAt) {}

    private static final class WindowState {
        final Long sessionId;
        final Long userId;
        final long windowStartMs;
        final LocalDateTime recordedAt;
        String deviceId;
        boolean sawValid;
        Integer maxBpm;
        Integer lastBpm;
        Double lastRpm;
        Double lastWeight;

        WindowState(Long sessionId, Long userId, long windowStartMs, LocalDateTime recordedAt) {
            this.sessionId = sessionId;
            this.userId = userId;
            this.windowStartMs = windowStartMs;
            this.recordedAt = recordedAt;
        }

        void apply(Integer pulse, Double rpm, Double weightKg, String deviceId) {
            this.deviceId = deviceId;
            if (pulse != null) lastBpm = pulse;
            if (pulse != null && pulse > 0) {
                int bpm = pulse;
                this.sawValid = true;
                if (this.maxBpm == null || bpm > this.maxBpm) {
                    this.maxBpm = bpm;
                }
            }
            if (rpm != null) this.lastRpm = rpm;
            if (weightKg != null && weightKg > 0) {
                this.lastWeight = weightKg;
            }
        }
    }

    // Run on the MQTT callback before a simultaneous RFID scan can be claimed.
    // Only touch the in-memory scale reading, leaving database work on the worker.
    public void observeScale(Map<String, Object> payload, LocalDateTime receivedAt) {
        if (payload == null || !hasWeight(payload)) return;
        if (payload.get("v") != null && (!(payload.get("v") instanceof Number v) || v.doubleValue() != 1)) return;
        preview.observeWeight(receivedAt, readWeightKg(payload), deviceId(payload));
    }

    private static String deviceId(Map<String, Object> payload) {
        return payload.get("deviceId") instanceof String id && !id.isBlank() ? id.trim() : "ESP32-BIKE-01";
    }

    private static boolean hasWeight(Map<String, Object> payload) {
        return payload.containsKey("weight") || payload.containsKey("weightKg");
    }

    @Transactional
    public String handlePayload(String json) {
        return handlePayload(json, LocalDateTime.now(clock));
    }

    @Transactional
    public String handlePayload(String json, LocalDateTime receivedAt) {
        var payload = MqttPayloadParser.parseOrNull(json);
        observeScale(payload, receivedAt);
        return processTelemetry(payload, receivedAt);
    }

    // The callback already observed this packet's weight before dispatching any RFID scan.
    @Transactional
    public String processTelemetry(Map<String, Object> m, LocalDateTime receivedAt) {
        if (m == null) return "invalid: Cannot parse payload (expected JSON or key=value CSV)";
        try {

            // Version opsional: jika dikirim wajib 1, jika tidak dikirim dianggap 1
            if (m.containsKey("v") && m.get("v") != null) {
                int v = intField(m, "v", 1, 1);
                if (v != 1)
                    return "invalid: version";
            }

            int bpm = m.get("bpm") == null ? 0 : intField(m, "bpm", 0, 250);
            double rpm = m.containsKey("rpm") && m.get("rpm") != null
                    ? doubleField(m, "rpm", -1.0, RollerMotion.MAX_ROLLER_RPM)
                    : -1.0;
            Double weightKg = readWeightKg(m);

            String deviceId = deviceId(m);
            if (deviceId.length() > 50) deviceId = deviceId.substring(0, 50);

            // Link opsional: jika tidak dikirim, dianggap terhubung (true)
            boolean link = !m.containsKey("link") || m.get("link") == null || intField(m, "link", 0, 1) == 1;

            boolean hasBpm = m.containsKey("bpm") || !link;
            Double roller = m.containsKey("rpm") ? rpm : null;
            boolean missing = !hasBpm && roller == null && weightKg == null;
            if (missing && !hasWeight(m)) return "invalid: missing sensor data";
            Integer pulse = hasBpm ? (link ? bpm : 0) : null;
            Optional<ActiveSession> active = resolveActiveSession();
            boolean valid = link && bpm > 0;
            if (active.isPresent() && receivedAt.isBefore(active.get().startTime())) return "before session";
            // Separate sensor packets may straddle windows. Compare with the previous
            // live readings before aggregation can overwrite a pause or resume.
            boolean transition = false;
            if (minIntervalMs > 0 && active.isPresent()) {
                var before = preview.latest(active.get().sessionId(), receivedAt);
                transition = (pulse != null && CalorieService.validBpm(pulse)
                        != (before.bpm() != null && CalorieService.validBpm(before.bpm())))
                        || (m.containsKey("rpm") && CalorieService.activeRoller(rpm)
                        != (before.rpm() != null && CalorieService.activeRoller(before.rpm())));
            }
            preview.accept(active.map(ActiveSession::sessionId).orElse(null), receivedAt,
                    hasBpm, valid ? bpm : null,
                    m.containsKey("rpm"), rpm < 0 ? null : rpm,
                    hasWeight(m), weightKg);
            if (missing) return "invalid: missing sensor data";
            if (active.isEmpty()) return "no active session";
            ActiveSession session = active.get();

            // Evaluasi kontrol/buzzer tetap setiap pesan valid agar respons tetap real-time
            if (valid) {
                User riderRef = session.userId() != null
                        ? entityManager.getReference(User.class, session.userId())
                        : null;
                controlService.evaluateTelemetry(bpm, riderRef);
            }

            // Mode lama: simpan setiap pesan (interval 0 / nonaktif)
            if (minIntervalMs <= 0) {
                SensorLog savedLog = sensorLogRepository.save(buildLog(
                        session.sessionId(), session.userId(), deviceId,
                        valid ? bpm : null, pulse, roller, weightKg,
                        receivedAt, valid));
                log.info("[telemetry] tersimpan ke DB -> logId={}, sessionId={}, bpm={}, rpm={}, weight={}",
                        savedLog.getLogId(), session.sessionId(), savedLog.getBpm(), savedLog.getRpm(), savedLog.getWeightKg());
                return "saved";
            }

            long nowMs = clock.millis();
            WindowSnapshot toFlush = null;

            synchronized (windowLock) {
                WindowState st = windows.get(session.sessionId());
                if (st == null) {
                    st = new WindowState(session.sessionId(), session.userId(), nowMs, receivedAt);
                    windows.put(session.sessionId(), st);
                } else if (nowMs - st.windowStartMs >= minIntervalMs
                        || !receivedAt.isBefore(st.recordedAt.plus(minIntervalMs, ChronoUnit.MILLIS))
                        || transition) {
                    toFlush = snapshotOf(st);
                    st = new WindowState(session.sessionId(), session.userId(), nowMs, receivedAt);
                    windows.put(session.sessionId(), st);
                }
                st.apply(pulse, roller, weightKg, deviceId);
            }

            if (toFlush != null) {
                return persistSnapshot(toFlush) ? "saved" : "buffered";
            }
            return "buffered";
        } catch (IllegalArgumentException e) {
            return "invalid: " + e.getMessage();
        } catch (Exception e) {
            log.error("[telemetry] gagal menyimpan ke DB", e);
            return "error: " + e.getClass().getSimpleName();
        }
    }

    /** Simpan window yang masih tertampung untuk sesi tertentu (mis. saat sesi diakhiri). */
    @Transactional
    public void flushSession(Long sessionId) {
        if (sessionId == null || minIntervalMs <= 0) {
            return;
        }
        WindowSnapshot snap;
        synchronized (windowLock) {
            WindowState st = windows.remove(sessionId);
            if (st == null) {
                return;
            }
            snap = snapshotOf(st);
        }
        persistSnapshot(snap);
    }

    /** Simpan semua window yang sudah melewati interval (untuk aliran data yang berhenti). */
    @Scheduled(fixedDelayString = "${telemetry.persist.flush-interval-ms:2000}")
    @Transactional
    public void flushExpiredWindows() {
        if (minIntervalMs <= 0 || windows.isEmpty()) return;
        long nowMs = clock.millis();
        for (var entry : windows.entrySet()) {
            WindowState window = entry.getValue();
            if (nowMs - window.windowStartMs < minIntervalMs) continue;
            // Lock in the same order as session finalization. Do not flush a newer window.
            var session = sessionRepository.findByIdForUpdate(entry.getKey());
            synchronized (windowLock) {
                if (!windows.remove(entry.getKey(), window)) continue;
            }
            if (session.isPresent() && SessionService.ACTIVE.equals(session.get().getStatus())) {
                persistSnapshot(snapshotOf(window));
            }
        }
    }

    /** Hapus cache sesi aktif agar perubahan sesi langsung terbaca. */
    public void invalidateSessionCache() {
        cachedSession = null;
    }

    private Optional<ActiveSession> resolveActiveSession() {
        long nowMs = clock.millis();
        if (sessionCacheTtlMs > 0) {
            CachedSession cached = cachedSession;
            if (cached != null && cached.expiresAtMs() > nowMs) {
                return Optional.of(cached.session());
            }
        }
        Optional<Session> active = sessionService.getObject().findCurrentActive();
        if (active.isEmpty()) {
            return Optional.empty();
        }
        Session s = active.get();
        Long sessionId = s.getSessionId();
        Long userId = s.getUser() != null ? s.getUser().getUserId() : null;
        ActiveSession current = new ActiveSession(sessionId, userId, s.getStartTime());
        if (sessionCacheTtlMs > 0) {
            cachedSession = new CachedSession(current, nowMs + sessionCacheTtlMs);
        }
        return Optional.of(current);
    }

    private static WindowSnapshot snapshotOf(WindowState st) {
        return new WindowSnapshot(st.sessionId, st.userId, st.deviceId, st.sawValid,
                st.maxBpm, st.lastBpm, st.lastRpm, st.lastWeight, st.recordedAt);
    }

    private boolean persistSnapshot(WindowSnapshot snap) {
        if (snap.lastBpm() == null && snap.lastRpm() == null && snap.lastWeight() == null) {
            return false;
        }
        SensorLog savedLog = sensorLogRepository.save(buildLog(
                snap.sessionId(), snap.userId(), snap.deviceId,
                snap.sawValid() ? snap.maxBpm() : null, snap.lastBpm(),
                snap.lastRpm(), snap.lastWeight(),
                snap.recordedAt(), snap.sawValid()));
        log.info("[telemetry] window tersimpan -> logId={}, sessionId={}, bpmMax={}, rpm={}, weight={}, valid={}",
                savedLog.getLogId(), snap.sessionId(), savedLog.getBpm(), savedLog.getRpm(),
                savedLog.getWeightKg(), savedLog.getIsValid());
        return true;
    }

    private SensorLog buildLog(Long sessionId, Long userId, String deviceId,
                               Integer bpm, Integer lastBpm, Double rpm, Double weightKg,
                               LocalDateTime recordedAt, boolean valid) {
        Session sessionRef = entityManager.getReference(Session.class, sessionId);
        User userRef = userId != null ? entityManager.getReference(User.class, userId) : null;
        return SensorLog.builder()
                .session(sessionRef)
                .user(userRef)
                .deviceId(deviceId)
                .dataSource("LIVE")
                .bpm(bpm)
                .lastBpm(lastBpm)
                .rpmUnavailable(rpm != null && rpm < 0)
                .rpm(rpm != null && rpm >= 0 ? rpm : null)
                .weightKg(weightKg)
                .recordedAt(recordedAt)
                .isValid(valid)
                .build();
    }

    // Berat opsional. Abaikan pembacaan yang rusak agar BPM dan RPM tetap tersimpan.
    private static Double readWeightKg(Map<String, Object> payload) {
        Object grams = payload.get("weight");
        Object value = grams != null ? grams : payload.get("weightKg");
        if (!(value instanceof Number number)) {
            return null;
        }
        double kg = grams != null ? number.doubleValue() / 1000.0 : number.doubleValue();
        return kg > 0 && kg <= 250.0 ? kg : null;
    }

    private static int intField(Map<String, Object> m, String key, int lo, int hi) {
        Object v = m.get(key);
        if (!(v instanceof Number n)) {
            throw new IllegalArgumentException(key + " missing/not number");
        }
        double number = n.doubleValue();
        if (!Double.isFinite(number) || number < lo || number > hi) {
            throw new IllegalArgumentException(key + " out of range");
        }
        return (int) Math.round(number);
    }

    private static double doubleField(Map<String, Object> m, String key, double lo, double hi) {
        Object v = m.get(key);
        if (!(v instanceof Number n)) {
            throw new IllegalArgumentException(key + " missing/not number");
        }
        double d = n.doubleValue();
        if (!Double.isFinite(d) || d < lo || d > hi) {
            throw new IllegalArgumentException(key + " out of range");
        }
        return d;
    }
}
