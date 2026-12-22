package com.nganu.delivery_dash.service;

import java.time.LocalDateTime;
import org.springframework.stereotype.Component;

/** One bike. Keep independent live readings for the session or the idle preview viewer. */
@Component
@lombok.RequiredArgsConstructor
public class SensorPreview {
    private static final int TIMEOUT_SECONDS = 10;
    private final RollerMotion motion;
    private String viewer;
    private Long sessionId;
    private LocalDateTime opened, lastPoll, lastPacket;
    private Reading<Integer> bpm;
    private Reading<Double> rpm, weight;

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
        } else if (viewer == null || time.isBefore(opened) || !time.isBefore(lastPoll.plusSeconds(TIMEOUT_SECONDS))) return;
        if (hasBpm) bpm = new Reading<>(pulse, time);
        if (hasRpm) rpm = new Reading<>(roller, time);
        if (hasWeight) weight = new Reading<>(kg, time);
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
