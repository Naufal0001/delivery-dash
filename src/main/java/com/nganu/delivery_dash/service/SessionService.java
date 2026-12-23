package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.request.SessionEndRequest;
import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.entity.DeliveryHistory;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.DeliveryHistoryRepository;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.SensorLogRepository.SensorStats;
import com.nganu.delivery_dash.repository.SensorLogRepository.RpmSample;
import org.springframework.data.domain.PageRequest;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Pintu tunggal siklus hidup sesi: MULAI (web/RFID/Unity) dan AKHIRI (web/Unity/otomatis).
 *
 * Aturan mulai (hanya ada 1 sepeda, jadi maksimal 1 sesi "active"):
 *  - tidak ada sesi aktif                     -> buat sesi baru
 *  - sesi aktif milik user yang SAMA          -> pakai sesi itu (tidak membuat duplikat)
 *  - sesi aktif milik user LAIN & masih segar -> 409 Conflict (TIDAK menimpa)
 *  - sesi aktif milik user lain & basi        -> ditandai "abandoned" (statistik tetap dihitung), lalu sesi baru
 *
 * "Basi" = tidak ada pembacaan valid (BPM valid atau roller bergerak) selama session.stale-minutes
 * (default 30 menit); jika belum ada pembacaan valid sama sekali, dihitung dari startTime.
 *
 * startSession sengaja TIDAK @Transactional: synchronized + transaksi Spring melepas lock sebelum commit,
 * sehingga dua request bisa lolos bersamaan. Tanpa transaksi, tiap save() langsung commit di dalam lock.
 * Berlaku untuk SATU instance backend; untuk beberapa instance perlu kunci di level database.
 *
 * Aturan akhiri: hanya sesi berstatus "active" yang boleh diakhiri (selain itu 409), dan baris sesi
 * dikunci (SELECT ... FOR UPDATE) agar web & Unity tidak saling menimpa.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SessionService {

    public static final String ACTIVE = "active";
    public static final String COMPLETED = "completed";
    public static final String ABANDONED = "abandoned";

    private final SessionRepository sessionRepository;
    private final SensorLogRepository sensorLogRepository;
    private final DeliveryHistoryRepository deliveryHistoryRepository;
    private final CalorieService calorieService;
    private final SensorPreview preview;
    private final SystemLogService systemLogService;
    private final TelemetryService telemetryService;

    @Value("${session.stale-minutes:30}")
    private long staleMinutes;

    private final RollerMotion motion;

    // MQTT writes serially. Keep recent sensor readings and totals for the single bike.
    // On restart or session change, replay committed samples in bounded batches.
    private record RideKey(Long id, Double kg, Integer age, String gender) {}
    private RideKey trackedSession;
    private LocalDateTime lastEvent;
    private double pendingKcal;
    private RpmSample lastRpm;
    private boolean rollerAvailable;
    private RpmSample lastHeartRate;
    private long lastLogId;
    private double meters;
    private Double kcal;
    private record Totals(double meters, Double kcal) {}

    private synchronized Totals totals(Session session) {
        Long sessionId = session.getSessionId();
        User rider = session.getUser();
        var key = new RideKey(sessionId, session.getWeightKg(),
                CalorieService.ageOf(rider.getBirthDate()), rider.getGender());
        if (!key.equals(trackedSession)) {
            trackedSession = key;
            lastEvent = null;
            pendingKcal = 0;
            lastRpm = null;
            rollerAvailable = false;
            lastHeartRate = null;
            lastLogId = 0;
            meters = 0;
            kcal = null;
        }
        var page = PageRequest.of(0, 512);
        List<RpmSample> batch;
        do {
            batch = sensorLogRepository.activitySamples(sessionId, lastLogId, page);
            for (var sample : batch) {
                lastLogId = sample.id();
                if (lastEvent != null && sample.time().isBefore(lastEvent)) continue;
                // Split the open RPM interval at pulse changes and expiry. Only commit it
                // once the next roller sample confirms the gap was short enough.
                if (rollerAvailable && lastHeartRate != null) {
                    var expiry = lastHeartRate.time().plusSeconds(SensorPreview.TIMEOUT_SECONDS);
                    var end = sample.time().isBefore(expiry) ? sample.time() : expiry;
                    if (end.isAfter(lastEvent)) {
                        var rate = calorieService.rate(rider, key.kg(), lastHeartRate.bpm(), lastRpm.rpm());
                        if (rate.kcalPerMinute() != null) {
                            pendingKcal += rate.kcalPerMinute() * Duration.between(lastEvent, end).toNanos() / 60e9;
                        }
                    }
                }
                lastEvent = sample.time();
                if (Boolean.TRUE.equals(sample.rpmUnavailable())) rollerAvailable = false;
                if (sample.bpm() != null) lastHeartRate = sample.bpm() > 0 ? sample : null;
                if (sample.rpm() == null || sample.rpm() < 0) continue;
                meters += motion.metersBetween(lastRpm, sample);
                if (motion.intervalSeconds(lastRpm, sample) > 0 && pendingKcal > 0) {
                    kcal = (kcal == null ? 0 : kcal) + pendingKcal;
                }
                pendingKcal = 0;
                lastRpm = sample;
                rollerAvailable = true;
            }
        } while (batch.size() == page.getPageSize());
        return new Totals(meters, kcal == null ? null : round1(kcal));
    }

    public record StartResult(Session session, boolean resumed) {}

    public synchronized SensorPreview.Snapshot preview(Long userId) {
        if (findCurrentActive().isPresent()) return SensorPreview.Snapshot.busy();
        return preview.read("USER:" + userId, LocalDateTime.now());
    }

    public synchronized SensorPreview.Snapshot monitor(AuthPrincipal me) {
        Session current = findCurrentActive().orElse(null);
        if (current == null) return preview.read(me.role() + ":" + me.id(), LocalDateTime.now());
        if (!me.isAdmin() && !current.getUser().getUserId().equals(me.id())) return SensorPreview.Snapshot.busy();
        return preview.readSession(current.getSessionId(), current.getStartTime(), LocalDateTime.now());
    }

    // ------------------------------------------------------------------ MULAI

    public synchronized StartResult startSession(User user, String source) {
        if (RfidScanService.normalize(user.getRfidUid()) == null) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN,
                    "Akun Anda belum terhubung dengan kartu RFID. Hubungi admin untuk mendaftarkan kartu.");
        }
        List<Session> actives = sessionRepository.findActiveWithUser();   // terbaru lebih dulu
        Session holder = null;
        for (Session s : actives) {
            if (holder == null && !isStale(s)) {
                holder = s;                       // sesi segar terbaru = pemegang sepeda
            } else {
                abandon(s, "stale/duplikat");     // basi, atau duplikat lama
            }
        }

        if (holder != null) {
            if (holder.getUser().getUserId().equals(user.getUserId())) {
                telemetryService.invalidateSessionCache();
                log.info("[session] {} login user={} -> melanjutkan sesi {}", source, user.getUserId(), holder.getSessionId());
                return new StartResult(holder, true);
            }
            log.warn("[session] {} login user={} DITOLAK: sepeda dipakai user={} (sesi {})",
                    source, user.getUserId(), holder.getUser().getUserId(), holder.getSessionId());
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Sepeda sedang dipakai oleh " + holder.getUser().getName()
                            + ". Akhiri sesi tersebut terlebih dahulu.");
        }

        // Freeze the weight once, before opening the live session and clearing the preview.
        LocalDateTime start = LocalDateTime.now();
        Double sensorWeight = preview.startingWeight(user.getUserId(), start);
        Session created = sessionRepository.save(Session.builder()
                .user(user)
                .status(ACTIVE)
                .weightKg(sensorWeight != null ? sensorWeight : user.getWeightKg())
                .startTime(start.truncatedTo(ChronoUnit.MICROS))
                .build());
        telemetryService.invalidateSessionCache();
        preview.readSession(created.getSessionId(), created.getStartTime(), LocalDateTime.now());
        log.info("[session] {} login user={} -> sesi baru {}", source, user.getUserId(), created.getSessionId());
        return new StartResult(created, false);
    }

    /** Sesi aktif milik user (untuk memulihkan dashboard setelah refresh). */
    public Optional<Session> findActiveForUser(Long userId) {
        return sessionRepository.findFirstByUser_UserIdAndStatusOrderByStartTimeDesc(userId, ACTIVE)
                .filter(s -> !isStale(s));
    }

    /** Sesi aktif sepeda saat ini (maksimal 1 karena hanya ada 1 sepeda). */
    public Optional<Session> findCurrentActive() {
        return sessionRepository.findActiveWithUser().stream()
                .filter(s -> !isStale(s))
                .findFirst();
    }

    // ------------------------------------------------------------------ AKHIRI

    /** Diakhiri dari web dashboard: durasi dihitung server, statistik dari log sensor. */
    @Transactional
    public Session finishFromWeb(Long sessionId, AuthPrincipal caller) {
        Session session = lockActive(sessionId);
        if (!caller.isAdmin() && !session.getUser().getUserId().equals(caller.id())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sesi ini bukan milik Anda");
        }
        telemetryService.flushSession(sessionId);
        LocalDateTime now = LocalDateTime.now();
        int durationSec = secondsBetween(session.getStartTime(), now);
        applySensorStats(session, durationSec, true);
        session.setStatus(COMPLETED);
        session.setEndTime(now);
        preview.sessionEnded(sessionId, now);
        telemetryService.invalidateSessionCache();
        log.info("[session] sesi {} diakhiri dari WEB ({} dtk, {} kcal)", sessionId, durationSec, session.getCaloriesKcal());
        return sessionRepository.save(session);
    }

    /** Diakhiri dari game Unity: ringkasan game dipakai, field yang kosong dilengkapi dari log sensor. */
    @Transactional
    public Session finishFromGame(Long sessionId, SessionEndRequest request) {
        Session session = lockActive(sessionId);

        session.setDurationSec(request.getDurationSec());
        session.setDistanceM(request.getDistanceM());
        session.setTotalScore(request.getTotalScore());
        session.setAvgRpm(positiveOrNull(request.getAvgRpm()));
        session.setMaxRpm(positiveOrNull(request.getMaxRpm()));
        session.setAvgBpm(positiveOrNull(request.getAvgBpm()));
        session.setMaxBpm(positiveOrNull(request.getMaxBpm()));
        telemetryService.flushSession(sessionId);
        applySensorStats(session, request.getDurationSec(), false);   // hanya mengisi yang null
        session.setEndTime(LocalDateTime.now());
        session.setStatus(COMPLETED);
        telemetryService.invalidateSessionCache();

        if (request.getDeliveries() != null && !request.getDeliveries().isEmpty()) {
            List<DeliveryHistory> histories = request.getDeliveries().stream()
                    .map(dto -> DeliveryHistory.builder()
                            .session(session)
                            .packageCode(dto.getPackageCode().trim())
                            .startedAt(dto.getStartedAt() != null ? dto.getStartedAt() : session.getStartTime())
                            .deliveredAt(dto.getDeliveredAt())
                            .status(dto.getStatus().trim())
                            .distanceM(dto.getDistanceM())
                            .score(dto.getScore() != null ? dto.getScore() : 0)
                            .build())
                    .toList();
            deliveryHistoryRepository.saveAll(histories);
        }
        preview.sessionEnded(sessionId, session.getEndTime());
        log.info("[session] sesi {} diakhiri dari UNITY (skor {})", sessionId, session.getTotalScore());
        return sessionRepository.save(session);
    }

    // ------------------------------------------------------------------ RINGKASAN LIVE

    /**
     * Ringkasan sesi dengan statistik sensor dihitung pada saat ini (tanpa mengubah entity).
     * Dipakai agar sesi aktif sudah menampilkan rekap BPM, RPM, dan Weight sebelum dihentikan.
     */
    public SessionSummaryResponse buildLiveSummary(Session s) {
        SensorStats st = sensorLogRepository.statsForSession(s.getSessionId());
        int durationSec = secondsBetween(s.getStartTime(), LocalDateTime.now());
        Double avgBpm = st == null || st.getAvgBpm() == null ? null : round1(st.getAvgBpm());
        Double avgRpm = st == null || st.getAvgRpm() == null ? null : round1(st.getAvgRpm());
        Double avgWeight = st == null || st.getAvgWeightKg() == null ? null : round1(st.getAvgWeightKg());
        Double maxWeight = st == null || st.getMaxWeightKg() == null ? null : round1(st.getMaxWeightKg());
        Totals ride = totals(s);

        SessionSummaryResponse summary = SessionSummaryResponse.from(s);
        summary.setDurationSec(durationSec);
        summary.setDistanceM(ride.meters());
        summary.setAvgBpm(avgBpm);
        summary.setMaxBpm(st == null ? null : st.getMaxBpm());
        summary.setAvgRpm(avgRpm);
        summary.setMaxRpm(st == null ? null : st.getMaxRpm());
        summary.setAvgWeightKg(avgWeight);
        summary.setMaxWeightKg(maxWeight);
        summary.setCaloriesKcal(ride.kcal());
        return summary;
    }

    /** Data sensor terbaru + estimasi kalori berjalan untuk satu sesi (dipakai web & Unity). */
    public Map<String, Object> buildLatestTelemetry(Session session) {
        Long sessionId = session.getSessionId();
        int durationSec = secondsBetween(session.getStartTime(), LocalDateTime.now());
        SensorStats st = sensorLogRepository.statsForSession(sessionId);
        Double avgBpm = st == null || st.getAvgBpm() == null ? null : round1(st.getAvgBpm());
        Double avgRpm = st == null || st.getAvgRpm() == null ? null : round1(st.getAvgRpm());

        var latest = preview.latest(sessionId, LocalDateTime.now());
        var rate = calorieService.rate(session.getUser(), session.getWeightKg(), latest.bpm(), latest.rpm());
        boolean active = ACTIVE.equals(session.getStatus());
        Totals ride = active ? totals(session) : null;

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("sessionId", sessionId);
        response.put("status", session.getStatus());
        response.put("totalPoints", st.getTotalPoints());
        response.put("caloriesKcal", active ? ride.kcal() : session.getCaloriesKcal());
        response.put("calorieMethod", active ? rate.method() : "PAUSED");
        response.put("caloriesPerMinute", !active || rate.kcalPerMinute() == null ? null : round1(rate.kcalPerMinute()));
        response.put("elapsedSec", durationSec);
        response.put("avgBpm", avgBpm);
        response.put("avgRpm", avgRpm);
        response.put("rpm", latest.rpm());
        response.put("speedKmh", latest.speedKmh());
        response.put("distanceM", active ? Double.valueOf(ride.meters()) : session.getDistanceM());
        response.put("bpm", latest.bpm());
        response.put("weightKg", latest.weightKg());
        response.put("calorieWeightKg", session.getWeightKg());
        response.put("recordedAt", st.getRecordedAt());
        return response;
    }

    // ------------------------------------------------------------------ helper

    private Session lockActive(Long sessionId) {
        Session session = sessionRepository.findByIdForUpdate(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesi tidak ditemukan"));
        if (!ACTIVE.equals(session.getStatus())) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "Sesi sudah berstatus '" + session.getStatus() + "' dan tidak bisa diakhiri lagi");
        }
        return session;
    }

    /**
     * Mengisi statistik dari log sensor (dihitung di database).
     * overwrite=true  -> semua nilai diganti hasil hitungan (web / otomatis)
     * overwrite=false -> hanya field yang masih null (Unity mengirim sebagian)
     */
    private void applySensorStats(Session s, int durationSec, boolean overwrite) {
        SensorStats st = sensorLogRepository.statsForSession(s.getSessionId());
        Double avgBpm = st == null || st.getAvgBpm() == null ? null : round1(st.getAvgBpm());
        Double avgRpm = st == null || st.getAvgRpm() == null ? null : round1(st.getAvgRpm());
        Double avgWeight = st == null || st.getAvgWeightKg() == null ? null : round1(st.getAvgWeightKg());
        Double maxWeight = st == null || st.getMaxWeightKg() == null ? null : round1(st.getMaxWeightKg());

        s.setDurationSec(durationSec);
        if (overwrite || s.getAvgBpm() == null) s.setAvgBpm(avgBpm);
        if (overwrite || s.getMaxBpm() == null) s.setMaxBpm(st == null ? null : st.getMaxBpm());
        if (overwrite || s.getAvgRpm() == null) s.setAvgRpm(avgRpm);
        if (overwrite || s.getMaxRpm() == null) s.setMaxRpm(st == null ? null : st.getMaxRpm());
        if (overwrite || s.getAvgWeightKg() == null) s.setAvgWeightKg(avgWeight);
        if (overwrite || s.getMaxWeightKg() == null) s.setMaxWeightKg(maxWeight);
        Totals ride = totals(s);
        if (overwrite || s.getDistanceM() == null || s.getDistanceM() <= 0) {
            s.setDistanceM(ride.meters());
        }
        s.setCaloriesKcal(ride.kcal());
    }

    private boolean isStale(Session s) {
        LocalDateTime last = lastActivity(s);
        return last.isBefore(LocalDateTime.now().minusMinutes(staleMinutes));
    }

    private LocalDateTime lastActivity(Session s) {
        return sensorLogRepository.findLastActivityAt(s.getSessionId()).orElse(s.getStartTime());
    }

    /** Sesi basi ditutup otomatis; durasi dihitung sampai pembacaan valid terakhir. */
    private void abandon(Session s, String reason) {
        telemetryService.flushSession(s.getSessionId());
        LocalDateTime last = lastActivity(s);
        applySensorStats(s, secondsBetween(s.getStartTime(), last), true);
        s.setStatus(ABANDONED);
        s.setEndTime(last);
        preview.sessionEnded(s.getSessionId(), last);
        sessionRepository.save(s);
        log.info("[session] sesi {} ditandai abandoned ({})", s.getSessionId(), reason);
        systemLogService.record(SystemLogService.SESSION_ABANDONED,
                "Sesi " + s.getSessionId() + " milik user " + s.getUser().getUserId() + " ditutup otomatis (" + reason + ")");
    }

    private static int secondsBetween(LocalDateTime from, LocalDateTime to) {
        if (from == null || to == null || to.isBefore(from)) return 0;
        return (int) Math.min(Integer.MAX_VALUE, Duration.between(from, to).getSeconds());
    }

    private static Double positiveOrNull(Double v) {
        return v != null && v > 0 ? v : null;
    }

    private static Integer positiveOrNull(Integer v) {
        return v != null && v > 0 ? v : null;
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
