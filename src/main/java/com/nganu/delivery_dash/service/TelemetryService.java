package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.SensorLog;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.Map;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class TelemetryService {

    private final SessionRepository sessionRepository;
    private final SensorLogRepository sensorLogRepository;
    private final ControlService controlService;
    private final JsonParser jsonParser = JsonParserFactory.getJsonParser();

    @Transactional
    public String handlePayload(String json) {
        try {
            Map<String, Object> m = jsonParser.parseMap(json);

            // Version opsional: jika dikirim wajib 1, jika tidak dikirim dianggap 1
            if (m.containsKey("v") && m.get("v") != null) {
                int v = intField(m, "v", 1, 1);
                if (v != 1)
                    return "invalid: version";
            }

            int bpm = intField(m, "bpm", 0, 250);
            double rpm = m.containsKey("rpm") && m.get("rpm") != null
                    ? doubleField(m, "rpm", -1.0, 1000.0)
                    : 0.0;
            Double weightKg = null;
            if (m.containsKey("weight") && m.get("weight") != null) {
                weightKg = doubleField(m, "weight", 0.0, 250.0);
            } else if (m.containsKey("weightKg") && m.get("weightKg") != null) {
                weightKg = doubleField(m, "weightKg", 0.0, 250.0);
            }

            String deviceId = "ESP32-BIKE-01";
            if (m.get("deviceId") instanceof String rawDev && !rawDev.isBlank()) {
                String trimmed = rawDev.trim();
                deviceId = trimmed.length() <= 50 ? trimmed : trimmed.substring(0, 50);
            }

            // Link opsional: jika tidak dikirim, dianggap terhubung (true)
            boolean link = !m.containsKey("link") || m.get("link") == null || intField(m, "link", 0, 1) == 1;

            // Cari sesi aktif terbaru di database
            Optional<Session> active = sessionRepository.findFirstByStatusOrderByStartTimeDesc("active");
            if (active.isEmpty()) {
                return "no active session";
            }

            boolean valid = link && bpm > 0;
            Session activeSession = active.get();

            SensorLog savedLog = sensorLogRepository.save(SensorLog.builder()
                    .session(activeSession)
                    .user(activeSession.getUser())
                    .deviceId(deviceId)
                    .dataSource("LIVE")
                    .bpm(valid ? bpm : null)
                    .rpm(rpm < 0 ? null : rpm)
                    .weightKg(weightKg != null && weightKg > 0 ? weightKg : null)
                    .recordedAt(LocalDateTime.now())
                    .isValid(valid)
                    .build());

            if (valid) {
                controlService.evaluateTelemetry(savedLog.getBpm(), savedLog.getWeightKg(), activeSession.getUser());
            }

            log.info("[telemetry] tersimpan ke DB -> logId={}, sessionId={}, bpm={}, rpm={}, weight={}",
                    savedLog.getLogId(), activeSession.getSessionId(), savedLog.getBpm(), savedLog.getRpm(), savedLog.getWeightKg());

            return "saved";
        } catch (IllegalArgumentException e) {
            return "invalid: " + e.getMessage();
        } catch (Exception e) {
            log.error("[telemetry] gagal menyimpan ke DB", e);
            return "error: " + e.getClass().getSimpleName();
        }
    }

    private static int intField(Map<String, Object> m, String key, int lo, int hi) {
        Object v = m.get(key);
        if (!(v instanceof Number n)) {
            throw new IllegalArgumentException(key + " missing/not number");
        }
        int i = (int) Math.round(n.doubleValue());
        if (i < lo || i > hi) {
            throw new IllegalArgumentException(key + " out of range");
        }
        return i;
    }

    private static double doubleField(Map<String, Object> m, String key, double lo, double hi) {
        Object v = m.get(key);
        if (!(v instanceof Number n)) {
            throw new IllegalArgumentException(key + " missing/not number");
        }
        double d = n.doubleValue();
        if (d < lo || d > hi) {
            throw new IllegalArgumentException(key + " out of range");
        }
        return d;
    }
}
