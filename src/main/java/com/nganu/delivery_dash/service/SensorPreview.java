package com.nganu.delivery_dash.service;

import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.Arrays;
import org.springframework.stereotype.Component;

/** One bike. Keep independent live readings for the session or the idle preview viewer. */
@Component
@lombok.RequiredArgsConstructor
public class SensorPreview {
    static final int TIMEOUT_SECONDS = 10;
    private final RollerMotion motion;
    private String viewer;
    private Long sessionId;
    private LocalDateTime opened, lastPoll, lastPacket;
    private Reading<Integer> bpm;
    private Reading<Double> rpm, weight;
    // RFID can start a ride without a dashboard viewer. Keep this separate from live telemetry.
    private static final int MIN_WEIGHT_SAMPLES = 20;
    private static final int MIN_WEIGHT_SECONDS = 1;
    private static final int MAX_WEIGHT_AGE_SECONDS = 2;
    // Five nominal 50 ms periods. A longer outage is not evidence of stability.
    private static final Duration MAX_SAMPLE_GAP = Duration.ofMillis(250);
    private static final int MAX_BUFFERED_WEIGHTS = 256;
    private static final BigDecimal MAX_SPREAD_KG = new BigDecimal("0.5");
    private record ScaleSample(LocalDateTime time, Double kg, String owner, String deviceId) {}
    private final ArrayDeque<ScaleSample> recentWeights = new ArrayDeque<>(MIN_WEIGHT_SAMPLES);
    private LocalDateTime lastSessionEnd;
    // Match the minimum rider weight accepted by UpdateProfileRequest.
    private static final double MIN_RIDER_KG = 20.0;

    private boolean viewingAt(LocalDateTime time) {
        return viewer != null && !time.isBefore(opened) && time.isBefore(lastPoll.plusSeconds(TIMEOUT_SECONDS));
    }

    // A stale ride may remain open until the next RFID scan. Buffer readings now,
    // then discard samples belonging to that ride once its actual end is known.
    synchronized void observeWeight(LocalDateTime time, Double kg, String deviceId) {
        if (lastSessionEnd != null && time.isBefore(lastSessionEnd)) return;
        var last = recentWeights.peekLast();
        if (last != null && time.isBefore(last.time())) return;
        String owner = viewingAt(time) && viewer.startsWith("USER:") ? viewer : null;
        if (recentWeights.size() == MAX_BUFFERED_WEIGHTS) recentWeights.removeFirst();
        // Keep invalid samples so a window cannot skip a bad reading.
        recentWeights.addLast(new ScaleSample(time, kg, owner, deviceId));
    }

    synchronized void sessionEnded(Long id, LocalDateTime end) {
        if (lastSessionEnd == null || end.isAfter(lastSessionEnd)) lastSessionEnd = end;
        if (id.equals(sessionId)) clear();
        recentWeights.removeIf(sample -> !sample.time().isAfter(end));
    }

    synchronized Double startingWeight(Long userId, LocalDateTime start) {
        if (sessionId != null || recentWeights.size() < MIN_WEIGHT_SAMPLES) return null;
        ScaleSample newer = null;
        LocalDateTime requiredStart = null;
        String rider = "USER:" + userId;
        double[] weights = new double[recentWeights.size()];
        int count = 0;
        // Take the shortest consecutive suffix satisfying both count and elapsed time.
        var samples = recentWeights.descendingIterator();
        while (samples.hasNext()) {
            var sample = samples.next();
            // A callback may have appended data after the caller captured the start time.
            if (sample.time().isAfter(start)) continue;
            if (newer == null) {
                if (sample.time().isBefore(start.minusSeconds(MAX_WEIGHT_AGE_SECONDS))) return null;
                requiredStart = sample.time().minusSeconds(MIN_WEIGHT_SECONDS);
            } else if (!sample.deviceId().equals(newer.deviceId())
                    || Duration.between(sample.time(), newer.time()).compareTo(MAX_SAMPLE_GAP) > 0) {
                return null;
            }
            newer = sample;
            if (sample.owner() != null && !sample.owner().equals(rider)) return null;
            Double kg = sample.kg();
            if (kg == null || !Double.isFinite(kg) || kg < MIN_RIDER_KG || kg > 250.0) return null;
            weights[count++] = kg;
            if (count >= MIN_WEIGHT_SAMPLES && !sample.time().isAfter(requiredStart)) {
                Arrays.sort(weights, 0, count);
                BigDecimal spread = BigDecimal.valueOf(weights[count - 1]).subtract(BigDecimal.valueOf(weights[0]));
                if (spread.compareTo(MAX_SPREAD_KG) > 0) return null;
                int mid = count / 2;
                return count % 2 == 0 ? (weights[mid - 1] + weights[mid]) / 2 : weights[mid];
            }
        }
        return null;
    }

    private record Reading<T>(T value, LocalDateTime time) {
        T fresh(LocalDateTime cutoff) {
            return time.isAfter(cutoff) ? value : null;
        }
    }

    public record Snapshot(String status, Integer bpm, Double rpm, Double weightKg, Double speedKmh,
                           LocalDateTime bpmAt, LocalDateTime rpmAt, LocalDateTime weightAt,
                           Long sessionId, LocalDateTime openedAt) {
        public static Snapshot busy() {
            return new Snapshot("busy", null, null, null, null, null, null, null, null, null);
        }
    }

    synchronized void clear() {
        viewer = null;
        sessionId = null;
        bpm = null;
        rpm = weight = null;
        lastPacket = null;
    }

    synchronized void accept(Long activeId, LocalDateTime time, boolean hasBpm, Integer pulse,
                             boolean hasRpm, Double roller, boolean hasWeight, Double kg) {
        if (activeId != null) {
            if (sessionId == null && viewer == null) {
                sessionId = activeId;
                opened = time;
            }
            if (!activeId.equals(sessionId)) return;
        } else {
            if (lastSessionEnd != null && time.isBefore(lastSessionEnd)) return;
            if (!viewingAt(time)) return;
        }
        if (hasBpm) bpm = new Reading<>(pulse, time);
        if (hasRpm) rpm = new Reading<>(roller, time);
        if (hasWeight && (weight == null || !time.isBefore(weight.time()))) weight = new Reading<>(kg, time);
        lastPacket = time;
    }

    synchronized Snapshot latest(Long id, LocalDateTime now) {
        return id.equals(sessionId) ? snapshot(now.minusSeconds(TIMEOUT_SECONDS)) : Snapshot.busy();
    }

    synchronized Snapshot readSession(Long id, LocalDateTime started, LocalDateTime now) {
        if (id.equals(sessionId)) {
            opened = started;
        } else {
            clear();
            recentWeights.clear();
            sessionId = id;
            opened = started;
        }
        return snapshot(now.minusSeconds(TIMEOUT_SECONDS));
    }

    synchronized Snapshot read(String userId, LocalDateTime now) {
        LocalDateTime cutoff = now.minusSeconds(TIMEOUT_SECONDS);
        if (viewer == null || !lastPoll.isAfter(cutoff)) {
            clear();
            viewer = userId;
            opened = now;
        }
        if (!viewer.equals(userId)) return Snapshot.busy();
        lastPoll = now;
        return snapshot(cutoff);
    }

    private Snapshot snapshot(LocalDateTime cutoff) {
        Integer pulse = bpm == null ? null : bpm.fresh(cutoff);
        Double roller = rpm == null ? null : rpm.fresh(cutoff);
        Double kg = weight == null ? null : weight.fresh(cutoff);
        boolean disconnected = !(lastPacket == null ? opened : lastPacket).isAfter(cutoff);
        String status = disconnected ? "offline"
                : pulse != null && roller != null && kg != null ? "ready" : "waiting";
        return new Snapshot(status, pulse, roller, kg, roller == null ? null : motion.speedKmh(roller),
                pulse == null ? null : bpm.time(), roller == null ? null : rpm.time(),
                kg == null ? null : weight.time(), sessionId, opened);
    }
}
