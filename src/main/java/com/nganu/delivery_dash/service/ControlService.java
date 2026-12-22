package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.request.UpdateControlSettingRequest;
import com.nganu.delivery_dash.entity.ControlCommandLog;
import com.nganu.delivery_dash.entity.ControlSetting;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.mqtt.MqttControlAckEvent;
import com.nganu.delivery_dash.mqtt.MqttTestListener;
import com.nganu.delivery_dash.repository.AdminRepository;
import com.nganu.delivery_dash.repository.ControlCommandLogRepository;
import com.nganu.delivery_dash.repository.ControlSettingRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@Slf4j
@Service
@RequiredArgsConstructor
public class ControlService {

    public static final String MODE_AUTO = "AUTO";
    public static final String MODE_MANUAL = "MANUAL";
    public static final String STATE_ON = "ON";
    public static final String STATE_OFF = "OFF";
    public static final String STATUS_SENT = "SENT";
    public static final String STATUS_EXECUTED = "EXECUTED";
    public static final String STATUS_FAILED = "FAILED";

    private static final Long SINGLETON_ID = 1L;
    private static final String DEFAULT_DEVICE_ID = "ESP32-BIKE-01";

    private final ControlSettingRepository settingRepository;
    private final ControlCommandLogRepository commandLogRepository;
    private final AdminRepository adminRepository;
    private final SystemLogService systemLogService;
    private final ObjectProvider<MqttTestListener> mqttListenerProvider;
    private final JsonParser jsonParser = JsonParserFactory.getJsonParser();

    @Value("${telemetry.cache.setting-ttl-ms:1000}")
    private long settingCacheTtlMs;

    private volatile SettingSnapshot cachedSetting;

    private record SettingSnapshot(String automationMode, int bpmThreshold, boolean useUserMaxHr,
                                   boolean autoOffBelowThreshold, String buzzerState, long expiresAtMs) {}

    @Transactional
    public ControlSetting getOrCreateSetting() {
        return settingRepository.findById(SINGLETON_ID)
                .orElseGet(() -> settingRepository.save(ControlSetting.builder()
                        .id(SINGLETON_ID)
                        .automationMode(MODE_AUTO)
                        .buzzerState(STATE_OFF)
                        .bpmThreshold(170)
                        .useUserMaxHr(false)
                        .autoOffBelowThreshold(true)
                        .maxWeightKg(120.0)
                        .updatedAt(LocalDateTime.now())
                        .updatedBy("SYSTEM_DEFAULT")
                        .build()));
    }

    @Transactional
    public ControlSetting updateSettings(UpdateControlSettingRequest req, AuthPrincipal admin) {
        String mode = req.getAutomationMode().trim().toUpperCase(Locale.ROOT);
        if (!MODE_AUTO.equals(mode) && !MODE_MANUAL.equals(mode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "automationMode harus AUTO atau MANUAL");
        }
        ControlSetting setting = getOrCreateSetting();
        setting.setAutomationMode(mode);
        setting.setBpmThreshold(req.getBpmThreshold());
        setting.setUseUserMaxHr(Boolean.TRUE.equals(req.getUseUserMaxHr()));
        setting.setAutoOffBelowThreshold(Boolean.TRUE.equals(req.getAutoOffBelowThreshold()));
        setting.setMaxWeightKg(req.getMaxWeightKg());
        String actorLabel = resolveAdminLabel(admin);
        setting.setUpdatedAt(LocalDateTime.now());
        setting.setUpdatedBy(actorLabel);

        ControlSetting saved = settingRepository.save(setting);
        invalidateSettingCache();
        systemLogService.record(SystemLogService.CONTROL_COMMAND,
                "Pengaturan kontrol diperbarui oleh " + actorLabel
                        + ": mode=" + mode
                        + ", bpmThreshold=" + saved.getBpmThreshold()
                        + ", maxWeightKg=" + saved.getMaxWeightKg());
        return saved;
    }

    @Transactional
    public ControlCommandLog sendManualBuzzerCommand(String rawCommand, String reason, AuthPrincipal admin) {
        String cmd = normalizeCommand(rawCommand);
        String cleanReason = (reason == null || reason.isBlank())
                ? ("Perintah manual buzzer " + cmd + " oleh admin")
                : reason.trim();
        String trigger = resolveAdminLabel(admin);

        return dispatchBuzzerCommand(cmd, MODE_MANUAL, trigger, cleanReason);
    }

    private String resolveAdminLabel(AuthPrincipal admin) {
        if (admin == null) return "Admin";
        return adminRepository.findById(admin.id())
                .map(a -> a.getName() + " (" + a.getEmail() + ")")
                .orElse("Admin #" + admin.id());
    }

    @Transactional
    public void evaluateTelemetry(Integer bpm, User rider) {
        if (bpm == null) {
            return;
        }
        SettingSnapshot setting = currentSettingSnapshot();
        if (!MODE_AUTO.equals(setting.automationMode())) {
            return;
        }

        int effectiveThreshold = effectiveThreshold(setting, rider);
        if (bpm > effectiveThreshold && !STATE_ON.equals(setting.buzzerState())) {
            String reason = "BPM (" + bpm + ") melebihi ambang aman (" + effectiveThreshold + " BPM)";
            dispatchBuzzerCommand(STATE_ON, MODE_AUTO, "AUTO_BPM_THRESHOLD", reason);
        } else if (setting.autoOffBelowThreshold()
                && bpm <= effectiveThreshold
                && STATE_ON.equals(setting.buzzerState())) {
            boolean lastWasAuto = commandLogRepository
                    .findFirstByActuatorOrderByCreatedAtDescCommandIdDesc("buzzer")
                    .map(c -> MODE_AUTO.equals(c.getMode()))
                    .orElse(false);
            if (lastWasAuto) {
                String reason = "BPM (" + bpm + ") kembali di bawah ambang aman (" + effectiveThreshold + " BPM)";
                dispatchBuzzerCommand(STATE_OFF, MODE_AUTO, "AUTO_BPM_RECOVERY", reason);
            }
        }
    }

    public int getEffectiveThreshold(ControlSetting setting, User activeRider) {
        if (Boolean.TRUE.equals(setting.getUseUserMaxHr())
                && activeRider != null
                && activeRider.getMaxHr() != null
                && activeRider.getMaxHr() >= 60) {
            return activeRider.getMaxHr();
        }
        return setting.getBpmThreshold() != null ? setting.getBpmThreshold() : 170;
    }

    private int effectiveThreshold(SettingSnapshot setting, User activeRider) {
        if (setting.useUserMaxHr()
                && activeRider != null
                && activeRider.getMaxHr() != null
                && activeRider.getMaxHr() >= 60) {
            return activeRider.getMaxHr();
        }
        return setting.bpmThreshold();
    }

    private SettingSnapshot currentSettingSnapshot() {
        long nowMs = System.currentTimeMillis();
        if (settingCacheTtlMs > 0) {
            SettingSnapshot cached = cachedSetting;
            if (cached != null && cached.expiresAtMs() > nowMs) {
                return cached;
            }
        }
        ControlSetting s = getOrCreateSetting();
        SettingSnapshot snapshot = new SettingSnapshot(
                s.getAutomationMode(),
                s.getBpmThreshold() != null ? s.getBpmThreshold() : 170,
                Boolean.TRUE.equals(s.getUseUserMaxHr()),
                Boolean.TRUE.equals(s.getAutoOffBelowThreshold()),
                s.getBuzzerState(),
                nowMs + settingCacheTtlMs);
        if (settingCacheTtlMs > 0) {
            cachedSetting = snapshot;
        }
        return snapshot;
    }

    public void invalidateSettingCache() {
        cachedSetting = null;
    }

    @EventListener
    @Transactional
    public void onControlAck(MqttControlAckEvent event) {
        handleControlAck(event.payload());
    }

    private void handleControlAck(String payload) {
        if (payload == null || payload.isBlank()) {
            return;
        }
        try {
            Map<String, Object> m = jsonParser.parseMap(payload);
            String state = m.get("state") != null
                    ? String.valueOf(m.get("state")).trim().toUpperCase(Locale.ROOT)
                    : null;
            if (!STATE_ON.equals(state) && !STATE_OFF.equals(state)) {
                state = m.get("command") != null
                        ? String.valueOf(m.get("command")).trim().toUpperCase(Locale.ROOT)
                        : null;
            }
            LocalDateTime now = LocalDateTime.now();

            ControlCommandLog latestSent = commandLogRepository
                    .findFirstByActuatorAndStatusOrderByCreatedAtDescCommandIdDesc("buzzer", STATUS_SENT)
                    .orElse(null);

            if (latestSent != null) {
                latestSent.setStatus(STATUS_EXECUTED);
                latestSent.setExecutedAt(now);
                latestSent.setAckPayload(truncate(payload, 250));
                commandLogRepository.save(latestSent);
            }

            if (STATE_ON.equals(state) || STATE_OFF.equals(state)) {
                ControlSetting setting = getOrCreateSetting();
                setting.setBuzzerState(state);
                setting.setUpdatedAt(now);
                setting.setUpdatedBy("ESP32_ACK");
                settingRepository.save(setting);
                invalidateSettingCache();
            }
        } catch (Exception e) {
            log.warn("[control-ack] gagal mem-parse ACK '{}': {}", payload, e.getMessage());
        }
    }

    public List<ControlCommandLog> getRecentHistory(int limit) {
        int size = Math.max(1, Math.min(limit, 200));
        return commandLogRepository.findAllByOrderByCreatedAtDescCommandIdDesc(PageRequest.of(0, size));
    }

    private ControlCommandLog dispatchBuzzerCommand(String command, String mode, String triggerSource, String reason) {
        String payload = buildMqttPayload(command, mode, reason);
        MqttTestListener listener = mqttListenerProvider.getIfAvailable();
        boolean published = listener != null && listener.publishControl(payload);
        boolean mqttEnabled = listener != null && Boolean.TRUE.equals(listener.snapshot().get("enabled"));

        LocalDateTime now = LocalDateTime.now();
        String status = published ? STATUS_SENT : STATUS_FAILED;
        String finalReason = published
                ? reason
                : reason + (mqttEnabled ? " (MQTT broker belum terhubung)" : " (Mode demo: MQTT dinonaktifkan)");

        ControlCommandLog savedLog = commandLogRepository.save(ControlCommandLog.builder()
                .deviceId(DEFAULT_DEVICE_ID)
                .actuator("buzzer")
                .command(command)
                .mode(mode)
                .triggerSource(truncate(triggerSource, 100))
                .reason(truncate(finalReason, 255))
                .status(status)
                .createdAt(now)
                .build());

        // Sinkronkan state target agar loop AUTO tidak mengirim spam berulang saat broker offline/test mode
        ControlSetting setting = getOrCreateSetting();
        setting.setBuzzerState(command);
        setting.setUpdatedAt(now);
        setting.setUpdatedBy(truncate(triggerSource, 100));
        settingRepository.save(setting);
        invalidateSettingCache();

        systemLogService.record(
                MODE_AUTO.equals(mode) ? SystemLogService.CONTROL_AUTO : SystemLogService.CONTROL_COMMAND,
                "Buzzer " + command + " [" + mode + "] status=" + status + " | " + finalReason);
        return savedLog;
    }

    private static String normalizeCommand(String raw) {
        if (raw == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Perintah wajib ON atau OFF");
        }
        String cmd = raw.trim().toUpperCase(Locale.ROOT);
        if (!STATE_ON.equals(cmd) && !STATE_OFF.equals(cmd)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Perintah buzzer harus ON atau OFF");
        }
        return cmd;
    }

    private static String buildMqttPayload(String command, String mode, String reason) {
        return "{\"device\":\"buzzer\",\"command\":\"" + escapeJson(command)
                + "\",\"mode\":\"" + escapeJson(mode)
                + "\",\"reason\":\"" + escapeJson(reason) + "\"}";
    }

    private static String escapeJson(String s) {
        if (s == null) return "";
        return s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\r", " ")
                .replace("\n", " ");
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }
}
