package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.entity.ControlCommandLog;
import com.nganu.delivery_dash.entity.ControlSetting;
import com.nganu.delivery_dash.entity.SensorLog;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.SystemLog;
import com.nganu.delivery_dash.mqtt.MqttTestListener;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.SystemLogRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

@Service
@RequiredArgsConstructor
public class IotMonitoringService {

    private static final Set<Integer> ALLOWED_DAYS = Set.of(1, 3, 7, 14, 30);
    private static final int MAX_SERIES_POINTS = 240;
    private static final DateTimeFormatter LABEL_SHORT = DateTimeFormatter.ofPattern("dd/MM HH:mm");
    private static final DateTimeFormatter DATE_ONLY = DateTimeFormatter.ofPattern("yyyy-MM-dd");
    private static final DateTimeFormatter DATE_READABLE = DateTimeFormatter.ofPattern("dd MMM yyyy HH:mm");

    private final SensorLogRepository sensorLogRepository;
    private final SessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final SystemLogRepository systemLogRepository;
    private final SessionService sessionService;
    private final RollerMotion motion;
    private final ControlService controlService;
    private final MqttTestListener mqttListener;

    public Long resolveEffectiveUserId(AuthPrincipal me, Long requestedUserId) {
        return me.isAdmin() ? requestedUserId : me.id();
    }

    public String normalizeSourceFilter(String source) {
        if (source == null || source.isBlank() || "ALL".equalsIgnoreCase(source.trim())) {
            return null;
        }
        String upper = source.trim().toUpperCase(Locale.ROOT);
        if (!"LIVE".equals(upper) && !"IMPORT".equals(upper)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Filter sumber data harus ALL, LIVE, atau IMPORT");
        }
        return upper;
    }

    public int validateDays(int days) {
        if (!ALLOWED_DAYS.contains(days)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Periode hari harus salah satu dari: 1, 3, 7, 14, 30");
        }
        return days;
    }

    public String validateSensorType(String sensorType, boolean allowAll) {
        if (sensorType == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tipe sensor wajib diisi");
        }
        String norm = sensorType.trim().toLowerCase(Locale.ROOT);
        if (allowAll && "all".equals(norm)) {
            return "all";
        }
        if (!"bpm".equals(norm) && !"rpm".equals(norm) && !"weight".equals(norm)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Sensor tidak dikenali: " + sensorType);
        }
        return norm;
    }

    public Map<String, Object> getOverview(AuthPrincipal me, Long requestedUserId) {
        Long effectiveUserId = resolveEffectiveUserId(me, requestedUserId);
        ControlSetting setting = controlService.getOrCreateSetting();
        Map<String, Object> mqtt = mqttListener.snapshot();

        Session activeSessionEntity = me.isAdmin()
                ? sessionRepository.findActiveWithUser().stream().findFirst().orElse(null)
                : sessionService.findActiveForUser(me.id()).orElse(null);
        SessionSummaryResponse activeSession = activeSessionEntity != null
                ? sessionService.buildLiveSummary(activeSessionEntity)
                : null;

        int effectiveBpmThreshold = controlService.getEffectiveThreshold(
                setting, activeSessionEntity != null ? activeSessionEntity.getUser() : null);

        List<SensorLog> recentLogs = sensorLogRepository.findRecentScoped(effectiveUserId, PageRequest.of(0, 120));
        List<SensorLog> ascForSparkline = new ArrayList<>(recentLogs);
        Collections.reverse(ascForSparkline);

        SensorLog latestBpmLog = firstWithValue(recentLogs, "bpm");
        SensorLog latestRpmLog = firstWithValue(recentLogs, "rpm");
        SensorLog latestWeightLog = firstWithValue(recentLogs, "weight");

        List<Map<String, Object>> sensors = List.of(
                buildOverviewPanel("bpm", "Detak Jantung (BPM)", "BPM", latestBpmLog,
                        latestBpmLog != null && latestBpmLog.getBpm() != null ? latestBpmLog.getBpm().doubleValue() : null,
                        evaluateBpmStatus(latestBpmLog != null ? latestBpmLog.getBpm() : null, effectiveBpmThreshold),
                        (double) effectiveBpmThreshold,
                        extractSparkline(ascForSparkline, "bpm")),
                buildOverviewPanel("rpm", "Putaran Roller (RPM)", "RPM", latestRpmLog,
                        latestRpmLog != null ? latestRpmLog.getRpm() : null,
                        latestRpmLog != null && latestRpmLog.getRpm() != null ? (latestRpmLog.getRpm() > 0 ? "NORMAL" : "IDLE") : "NO_DATA",
                        null,
                        extractSparkline(ascForSparkline, "rpm")),
                buildOverviewPanel("weight", "Sensor Berat (Weight)", "kg", latestWeightLog,
                        latestWeightLog != null ? latestWeightLog.getWeightKg() : null,
                        evaluateWeightStatus(latestWeightLog != null ? latestWeightLog.getWeightKg() : null, setting.getMaxWeightKg()),
                        setting.getMaxWeightKg(),
                        extractSparkline(ascForSparkline, "weight"))
        );

        List<ControlCommandLog> lastCommands = controlService.getRecentHistory(1);
        Map<String, Object> controlSummary = new LinkedHashMap<>();
        controlSummary.put("automationMode", setting.getAutomationMode());
        controlSummary.put("buzzerState", setting.getBuzzerState());
        controlSummary.put("bpmThreshold", setting.getBpmThreshold());
        controlSummary.put("effectiveBpmThreshold", effectiveBpmThreshold);
        controlSummary.put("useUserMaxHr", setting.getUseUserMaxHr());
        controlSummary.put("autoOffBelowThreshold", setting.getAutoOffBelowThreshold());
        controlSummary.put("maxWeightKg", setting.getMaxWeightKg());
        controlSummary.put("updatedAt", setting.getUpdatedAt());
        controlSummary.put("lastCommand", lastCommands.isEmpty() ? null : lastCommands.get(0));

        long liveCount = recentLogs.stream().filter(l -> "LIVE".equalsIgnoreCase(l.getDataSource())).count();
        long importCount = recentLogs.stream().filter(l -> "IMPORT".equalsIgnoreCase(l.getDataSource())).count();
        Map<String, Object> dataSummary = new LinkedHashMap<>();
        dataSummary.put("recentSampleCount", recentLogs.size());
        dataSummary.put("liveCount", liveCount);
        dataSummary.put("importCount", importCount);
        dataSummary.put("lastUpdatedAt", recentLogs.isEmpty() ? null : recentLogs.get(0).getRecordedAt());

        List<Map<String, Object>> alerts = buildAlerts(mqtt, setting, effectiveBpmThreshold, latestBpmLog, latestWeightLog, me.isAdmin());

        List<Map<String, Object>> recentTable = recentLogs.stream().limit(10).map(this::toRecentRow).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("projectName", "DeliveryDash IoT Control Room");
        out.put("scopeLabel", resolveScopeLabel(me, effectiveUserId));
        out.put("mqtt", mqtt);
        out.put("activeSession", activeSession);
        out.put("sensors", sensors);
        out.put("controlSummary", controlSummary);
        out.put("dataSummary", dataSummary);
        out.put("alerts", alerts);
        out.put("recentReadings", recentTable);
        return out;
    }

    public Map<String, Object> getSensorDetail(String rawSensorType, int rawDays, String rawSource,
                                               Long requestedUserId, int rawRecordLimit, int rawRecordOffset,
                                               AuthPrincipal me) {
        String sensorType = validateSensorType(rawSensorType, false);
        int days = validateDays(rawDays);
        String dbSource = normalizeSourceFilter(rawSource);
        Long effectiveUserId = resolveEffectiveUserId(me, requestedUserId);
        int recordLimit = Math.max(1, Math.min(rawRecordLimit, 500));
        int recordOffset = Math.max(0, rawRecordOffset);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime since = now.minusDays(days);
        List<SensorLog> rows = sensorLogRepository.findForPeriod(since, effectiveUserId, dbSource);
        Optional<LocalDateTime> earliestOpt = sensorLogRepository.findEarliestRecordedAt(effectiveUserId, dbSource);

        ControlSetting setting = controlService.getOrCreateSetting();
        double threshold = "bpm".equals(sensorType)
                ? setting.getBpmThreshold()
                : ("weight".equals(sensorType) ? setting.getMaxWeightKg() : motion.highRpmThreshold());

        List<SensorLog> filtered = rows.stream()
                .filter(l -> extractSensorValue(l, sensorType) != null)
                .toList();

        Double latestVal = null;
        LocalDateTime lastUpdatedAt = null;
        String latestDevice = "ESP32-BIKE-01";
        String latestSource = null;
        if (!filtered.isEmpty()) {
            SensorLog last = filtered.get(filtered.size() - 1);
            latestVal = extractSensorValue(last, sensorType);
            lastUpdatedAt = last.getRecordedAt();
            latestDevice = last.getDeviceId();
            latestSource = last.getDataSource();
        }

        Map<String, Object> stats = computeStats(filtered, sensorType);
        Map<String, Object> coverage = computeCoverage(days, since, earliestOpt.orElse(null), filtered.size(), labelFor(sensorType));

        List<Map<String, Object>> series = downsampleSeries(filtered, sensorType);
        List<Map<String, Object>> dailyBuckets = computeDailyBuckets(filtered, sensorType);
        List<Map<String, Object>> distribution = computeDistribution(filtered, sensorType, setting);

        List<Map<String, Object>> records = new ArrayList<>();
        int totalRecords = filtered.size();
        int endIdx = Math.max(0, totalRecords - recordOffset);
        int startIdx = Math.max(0, endIdx - recordLimit);
        for (int i = endIdx - 1; i >= startIdx; i--) {
            SensorLog l = filtered.get(i);
            Double val = extractSensorValue(l, sensorType);
            Map<String, Object> rec = new LinkedHashMap<>();
            rec.put("logId", l.getLogId());
            rec.put("recordedAt", l.getRecordedAt());
            rec.put("deviceId", l.getDeviceId());
            rec.put("sensorType", sensorType);
            rec.put("value", round1(val));
            rec.put("unit", unitFor(sensorType));
            rec.put("dataSource", l.getDataSource());
            rec.put("isValid", l.getIsValid());
            rec.put("userName", resolveOwnerName(l));
            records.add(rec);
        }

        String status;
        if (latestVal == null) {
            status = "NO_DATA";
        } else if ("bpm".equals(sensorType)) {
            status = evaluateBpmStatus(latestVal.intValue(), setting.getBpmThreshold());
        } else if ("weight".equals(sensorType)) {
            status = evaluateWeightStatus(latestVal, setting.getMaxWeightKg());
        } else {
            status = latestVal > 0 ? "NORMAL" : "IDLE";
        }

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("sensorType", sensorType);
        out.put("label", labelFor(sensorType));
        out.put("unit", unitFor(sensorType));
        out.put("scopeLabel", resolveScopeLabel(me, effectiveUserId));
        out.put("days", days);
        out.put("sourceFilter", dbSource == null ? "ALL" : dbSource);
        out.put("latestValue", latestVal != null ? round1(latestVal) : null);
        out.put("latestDeviceId", latestDevice);
        out.put("latestSource", latestSource);
        out.put("lastUpdatedAt", lastUpdatedAt);
        out.put("status", status);
        out.put("threshold", threshold > 0 ? threshold : null);
        out.put("stats", stats);
        out.put("coverage", coverage);
        out.put("series", series);
        out.put("dailyBuckets", dailyBuckets);
        out.put("distribution", distribution);
        out.put("records", records);
        out.put("recordTotal", totalRecords);
        out.put("recordOffset", recordOffset);
        out.put("recordLimit", recordLimit);
        return out;
    }

    public Map<String, Object> getReportSummary(String rawSensor, int rawDays, String rawSource,
                                                Long requestedUserId, AuthPrincipal me) {
        String sensor = validateSensorType(rawSensor == null || rawSensor.isBlank() ? "all" : rawSensor, true);
        int days = validateDays(rawDays);
        String dbSource = normalizeSourceFilter(rawSource);
        Long effectiveUserId = resolveEffectiveUserId(me, requestedUserId);

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime since = now.minusDays(days);
        List<SensorLog> rows = sensorLogRepository.findForPeriod(since, effectiveUserId, dbSource);
        Optional<LocalDateTime> earliestOpt = sensorLogRepository.findEarliestRecordedAt(effectiveUserId, dbSource);

        List<String> targetSensors = "all".equals(sensor) ? List.of("bpm", "rpm", "weight") : List.of(sensor);
        List<Map<String, Object>> sensorSummaries = new ArrayList<>();
        for (String s : targetSensors) {
            List<SensorLog> matching = rows.stream().filter(l -> extractSensorValue(l, s) != null).toList();
            Map<String, Object> item = new LinkedHashMap<>();
            item.put("sensorType", s);
            item.put("label", labelFor(s));
            item.put("unit", unitFor(s));
            item.put("stats", computeStats(matching, s));
            sensorSummaries.add(item);
        }

        long liveCount = rows.stream().filter(l -> "LIVE".equalsIgnoreCase(l.getDataSource())).count();
        long importCount = rows.stream().filter(l -> "IMPORT".equalsIgnoreCase(l.getDataSource())).count();

        Map<String, Map<String, Object>> dailyMap = new TreeMap<>();
        for (SensorLog l : rows) {
            if (l.getRecordedAt() == null) continue;
            String d = l.getRecordedAt().toLocalDate().format(DATE_ONLY);
            dailyMap.computeIfAbsent(d, k -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("date", k);
                m.put("bpmSum", 0.0);
                m.put("bpmCount", 0);
                m.put("rpmSum", 0.0);
                m.put("rpmCount", 0);
                m.put("weightSum", 0.0);
                m.put("weightCount", 0);
                m.put("totalCount", 0);
                return m;
            });
            Map<String, Object> bucket = dailyMap.get(d);
            bucket.put("totalCount", (int) bucket.get("totalCount") + 1);
            if (l.getBpm() != null) {
                bucket.put("bpmSum", (double) bucket.get("bpmSum") + l.getBpm());
                bucket.put("bpmCount", (int) bucket.get("bpmCount") + 1);
            }
            if (l.getRpm() != null) {
                bucket.put("rpmSum", (double) bucket.get("rpmSum") + l.getRpm());
                bucket.put("rpmCount", (int) bucket.get("rpmCount") + 1);
            }
            if (l.getWeightKg() != null) {
                bucket.put("weightSum", (double) bucket.get("weightSum") + l.getWeightKg());
                bucket.put("weightCount", (int) bucket.get("weightCount") + 1);
            }
        }
        List<Map<String, Object>> dailyTrend = dailyMap.values().stream().map(b -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("date", b.get("date"));
            int bc = (int) b.get("bpmCount");
            int rc = (int) b.get("rpmCount");
            int wc = (int) b.get("weightCount");
            m.put("avgBpm", bc > 0 ? round1((double) b.get("bpmSum") / bc) : null);
            m.put("avgRpm", rc > 0 ? round1((double) b.get("rpmSum") / rc) : null);
            m.put("avgWeight", wc > 0 ? round1((double) b.get("weightSum") / wc) : null);
            m.put("count", b.get("totalCount"));
            return m;
        }).toList();

        List<Map<String, Object>> recentTable = new ArrayList<>();
        int startIdx = Math.max(0, rows.size() - 100);
        for (int i = rows.size() - 1; i >= startIdx; i--) {
            SensorLog l = rows.get(i);
            if (!"all".equals(sensor) && extractSensorValue(l, sensor) == null) {
                continue;
            }
            recentTable.add(toRecentRow(l));
        }

        Map<String, Object> coverage = computeCoverage(days, since, earliestOpt.orElse(null), rows.size(),
                "all".equals(sensor) ? "semua sensor" : labelFor(sensor));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("isAdminView", me.isAdmin());
        out.put("scopeLabel", resolveScopeLabel(me, effectiveUserId));
        out.put("sensor", sensor);
        out.put("days", days);
        out.put("sourceFilter", dbSource == null ? "ALL" : dbSource);
        out.put("generatedAt", now);
        out.put("totalRows", rows.size());
        out.put("liveCount", liveCount);
        out.put("importCount", importCount);
        out.put("coverage", coverage);
        out.put("sensorSummaries", sensorSummaries);
        out.put("dailyTrend", dailyTrend);
        out.put("records", recentTable);
        return out;
    }

    private Map<String, Object> buildOverviewPanel(String sensorType, String label, String unit, SensorLog latestLog,
                                                   Double latestVal, String status, Double threshold,
                                                   List<Map<String, Object>> sparkline) {
        Map<String, Object> panel = new LinkedHashMap<>();
        panel.put("sensorType", sensorType);
        panel.put("label", label);
        panel.put("unit", unit);
        panel.put("latestValue", latestVal != null ? round1(latestVal) : null);
        if ("rpm".equals(sensorType) && latestVal != null) {
            panel.put("speedKmh", motion.speedKmh(latestVal));
        }
        panel.put("status", status);
        panel.put("threshold", threshold);
        panel.put("recordedAt", latestLog != null ? latestLog.getRecordedAt() : null);
        panel.put("deviceId", latestLog != null ? latestLog.getDeviceId() : "ESP32-BIKE-01");
        panel.put("dataSource", latestLog != null ? latestLog.getDataSource() : null);
        panel.put("sparkline", sparkline);
        return panel;
    }

    private List<Map<String, Object>> extractSparkline(List<SensorLog> ascLogs, String sensorType) {
        List<Map<String, Object>> pts = new ArrayList<>();
        for (SensorLog l : ascLogs) {
            Double val = extractSensorValue(l, sensorType);
            if (val == null) continue;
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("label", l.getRecordedAt() != null ? l.getRecordedAt().format(LABEL_SHORT) : "-");
            p.put("value", round1(val));
            p.put("source", l.getDataSource());
            pts.add(p);
        }
        if (pts.size() > 24) {
            return pts.subList(pts.size() - 24, pts.size());
        }
        return pts;
    }

    private List<Map<String, Object>> buildAlerts(Map<String, Object> mqtt, ControlSetting setting,
                                                  int bpmThreshold, SensorLog latestBpmLog,
                                                  SensorLog latestWeightLog, boolean isAdmin) {
        List<Map<String, Object>> alerts = new ArrayList<>();
        boolean mqttEnabled = Boolean.TRUE.equals(mqtt.get("enabled"));
        boolean mqttConnected = Boolean.TRUE.equals(mqtt.get("mqttConnected"));

        if (!mqttEnabled) {
            alerts.add(alert("INFO", "mqtt-disabled", "Mode Demo (MQTT Nonaktif)",
                    "MQTT dimatikan pada profil ini; data menggunakan database lokal/simulasi.", LocalDateTime.now()));
        } else if (!mqttConnected) {
            alerts.add(alert("WARNING", "mqtt-offline", "Broker MQTT Terputus",
                    "Koneksi ke broker MQTT belum terhubung. Periksa jaringan atau broker.", LocalDateTime.now()));
        }

        if (ControlService.STATE_ON.equals(setting.getBuzzerState())) {
            alerts.add(alert("CRITICAL", "buzzer-on", "Buzzer Peringatan Aktif (ON)",
                    "Aktuator buzzer sedang menyala (" + setting.getAutomationMode() + ").", setting.getUpdatedAt()));
        }

        if (latestBpmLog != null && latestBpmLog.getBpm() != null && latestBpmLog.getBpm() > bpmThreshold) {
            alerts.add(alert("CRITICAL", "bpm-high", "BPM Melebihi Ambang Aman",
                    "Detak jantung " + latestBpmLog.getBpm() + " BPM melampaui batas " + bpmThreshold + " BPM.",
                    latestBpmLog.getRecordedAt()));
        }

        if (latestWeightLog != null && latestWeightLog.getWeightKg() != null
                && latestWeightLog.getWeightKg() > setting.getMaxWeightKg()) {
            alerts.add(alert("WARNING", "weight-high", "Beban Berat Melebihi Batas",
                    "Pembacaan berat " + round1(latestWeightLog.getWeightKg()) + " kg melebihi batas "
                            + round1(setting.getMaxWeightKg()) + " kg.",
                    latestWeightLog.getRecordedAt()));
        }

        if (isAdmin) {
            List<SystemLog> logs = systemLogRepository.findAllByOrderByTimestampDesc(PageRequest.of(0, 3));
            for (SystemLog sys : logs) {
                if (SystemLogService.TELEMETRY_INVALID.equals(sys.getErrorType())
                        || SystemLogService.MQTT_DISCONNECT.equals(sys.getErrorType())) {
                    alerts.add(alert("WARNING", "syslog-" + sys.getLogId(), sys.getErrorType(), sys.getMessage(), sys.getTimestamp()));
                }
            }
        }
        return alerts;
    }

    private static Map<String, Object> alert(String severity, String id, String title, String message, LocalDateTime ts) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", id);
        m.put("severity", severity);
        m.put("title", title);
        m.put("message", message);
        m.put("timestamp", ts);
        return m;
    }

    private Map<String, Object> computeStats(List<SensorLog> rows, String sensorType) {
        Map<String, Object> stats = new LinkedHashMap<>();
        if (rows.isEmpty()) {
            stats.put("average", null);
            stats.put("min", null);
            stats.put("max", null);
            stats.put("count", 0L);
            stats.put("liveCount", 0L);
            stats.put("importCount", 0L);
            stats.put("lastUpdatedAt", null);
            return stats;
        }
        double sum = 0;
        double min = Double.MAX_VALUE;
        double max = -Double.MAX_VALUE;
        long live = 0;
        long imp = 0;
        LocalDateTime last = null;
        for (SensorLog l : rows) {
            Double v = extractSensorValue(l, sensorType);
            if (v == null) continue;
            sum += v;
            if (v < min) min = v;
            if (v > max) max = v;
            if ("IMPORT".equalsIgnoreCase(l.getDataSource())) imp++;
            else live++;
            if (last == null || (l.getRecordedAt() != null && l.getRecordedAt().isAfter(last))) {
                last = l.getRecordedAt();
            }
        }
        long count = live + imp;
        stats.put("average", count > 0 ? round1(sum / count) : null);
        stats.put("min", count > 0 ? round1(min) : null);
        stats.put("max", count > 0 ? round1(max) : null);
        stats.put("count", count);
        stats.put("liveCount", live);
        stats.put("importCount", imp);
        stats.put("lastUpdatedAt", last);
        return stats;
    }

    private Map<String, Object> computeCoverage(int requestedDays, LocalDateTime since,
                                                LocalDateTime earliest, long rowCount, String targetLabel) {
        Map<String, Object> cov = new LinkedHashMap<>();
        cov.put("requestedDays", requestedDays);
        cov.put("earliestRecordAt", earliest);

        if (rowCount == 0) {
            cov.put("availableDays", 0);
            cov.put("isPartial", true);
            cov.put("notice", "Belum ada data " + targetLabel + " yang tercatat pada periode " + requestedDays + " hari terakhir.");
            return cov;
        }
        long availableDays = earliest != null
                ? Math.max(1, ChronoUnit.DAYS.between(earliest.toLocalDate(), LocalDate.now()) + 1)
                : 1;
        boolean partial = earliest == null || earliest.isAfter(since);
        cov.put("availableDays", Math.min(requestedDays, availableDays));
        cov.put("isPartial", partial);
        cov.put("notice", partial
                ? "Data di database baru tersedia sejak " + earliest.format(DATE_READABLE)
                        + " (" + Math.min(requestedDays, availableDays) + " dari " + requestedDays
                        + " hari yang dipilih)."
                : null);
        return cov;
    }

    private List<Map<String, Object>> downsampleSeries(List<SensorLog> rows, String sensorType) {
        if (rows.isEmpty()) return List.of();
        int step = Math.max(1, (int) Math.ceil(rows.size() / (double) MAX_SERIES_POINTS));
        List<Map<String, Object>> pts = new ArrayList<>();
        for (int i = 0; i < rows.size(); i += step) {
            SensorLog l = rows.get(i);
            Double v = extractSensorValue(l, sensorType);
            if (v == null) continue;
            Map<String, Object> p = new LinkedHashMap<>();
            p.put("timestamp", l.getRecordedAt());
            p.put("label", l.getRecordedAt() != null ? l.getRecordedAt().format(LABEL_SHORT) : "-");
            p.put("value", round1(v));
            p.put("source", l.getDataSource());
            p.put("deviceId", l.getDeviceId());
            pts.add(p);
        }
        return pts;
    }

    private List<Map<String, Object>> computeDailyBuckets(List<SensorLog> rows, String sensorType) {
        Map<String, List<Double>> grouped = new TreeMap<>();
        for (SensorLog l : rows) {
            Double v = extractSensorValue(l, sensorType);
            if (v == null || l.getRecordedAt() == null) continue;
            String d = l.getRecordedAt().toLocalDate().format(DATE_ONLY);
            grouped.computeIfAbsent(d, k -> new ArrayList<>()).add(v);
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (Map.Entry<String, List<Double>> entry : grouped.entrySet()) {
            List<Double> vals = entry.getValue();
            double sum = 0;
            double min = Double.MAX_VALUE;
            double max = -Double.MAX_VALUE;
            for (double v : vals) {
                sum += v;
                if (v < min) min = v;
                if (v > max) max = v;
            }
            Map<String, Object> b = new LinkedHashMap<>();
            b.put("date", entry.getKey());
            b.put("avg", round1(sum / vals.size()));
            b.put("min", round1(min));
            b.put("max", round1(max));
            b.put("count", vals.size());
            out.add(b);
        }
        return out;
    }

    private List<Map<String, Object>> computeDistribution(List<SensorLog> rows, String sensorType, ControlSetting setting) {
        if (rows.isEmpty()) return List.of();
        Map<String, Integer> counts = new LinkedHashMap<>();
        if ("bpm".equals(sensorType)) {
            int limit = setting.getBpmThreshold() != null ? setting.getBpmThreshold() : 170;
            counts.put("Istirahat (<80)", 0);
            counts.put("Normal (80-130)", 0);
            counts.put("Intens (131-" + limit + ")", 0);
            counts.put("Peringatan (>" + limit + ")", 0);
            for (SensorLog l : rows) {
                Integer bpm = l.getBpm();
                if (bpm == null) continue;
                if (bpm < 80) counts.merge("Istirahat (<80)", 1, Integer::sum);
                else if (bpm <= 130) counts.merge("Normal (80-130)", 1, Integer::sum);
                else if (bpm <= limit) counts.merge("Intens (131-" + limit + ")", 1, Integer::sum);
                else counts.merge("Peringatan (>" + limit + ")", 1, Integer::sum);
            }
        } else if ("rpm".equals(sensorType)) {
            counts.put("Diam / Rendah (<30)", 0);
            counts.put("Sedang (30-70)", 0);
            counts.put("Cepat (>70)", 0);
            for (SensorLog l : rows) {
                Double rpm = l.getRpm();
                if (rpm == null) continue;
                if (rpm < 30) counts.merge("Diam / Rendah (<30)", 1, Integer::sum);
                else if (rpm <= 70) counts.merge("Sedang (30-70)", 1, Integer::sum);
                else counts.merge("Cepat (>70)", 1, Integer::sum);
            }
        } else {
            double maxW = setting.getMaxWeightKg() != null ? setting.getMaxWeightKg() : 120.0;
            counts.put("Ringan (<55 kg)", 0);
            counts.put("Normal (55-85 kg)", 0);
            counts.put("Berat (86-" + (int) maxW + " kg)", 0);
            counts.put("Berlebih (>" + (int) maxW + " kg)", 0);
            for (SensorLog l : rows) {
                Double w = l.getWeightKg();
                if (w == null) continue;
                if (w < 55) counts.merge("Ringan (<55 kg)", 1, Integer::sum);
                else if (w <= 85) counts.merge("Normal (55-85 kg)", 1, Integer::sum);
                else if (w <= maxW) counts.merge("Berat (86-" + (int) maxW + " kg)", 1, Integer::sum);
                else counts.merge("Berlebih (>" + (int) maxW + " kg)", 1, Integer::sum);
            }
        }
        List<Map<String, Object>> slices = new ArrayList<>();
        for (Map.Entry<String, Integer> e : counts.entrySet()) {
            Map<String, Object> s = new LinkedHashMap<>();
            s.put("label", e.getKey());
            s.put("value", e.getValue());
            slices.add(s);
        }
        return slices;
    }

    private Map<String, Object> toRecentRow(SensorLog l) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("logId", l.getLogId());
        m.put("recordedAt", l.getRecordedAt());
        m.put("deviceId", l.getDeviceId());
        m.put("userName", resolveOwnerName(l));
        m.put("bpm", l.getBpm());
        m.put("rpm", l.getRpm() != null ? round1(l.getRpm()) : null);
        m.put("weightKg", l.getWeightKg() != null ? round1(l.getWeightKg()) : null);
        m.put("dataSource", l.getDataSource());
        m.put("isValid", l.getIsValid());
        return m;
    }

    private String resolveScopeLabel(AuthPrincipal me, Long effectiveUserId) {
        if (!me.isAdmin()) {
            return userRepository.findById(me.id())
                    .map(u -> "Pengguna: " + u.getName())
                    .orElse("Pengguna #" + me.id());
        }
        if (effectiveUserId == null) {
            return "Semua Pengguna (Sistem)";
        }
        return userRepository.findById(effectiveUserId)
                .map(u -> "Pengguna: " + u.getName())
                .orElse("Pengguna #" + effectiveUserId);
    }

    private static String resolveOwnerName(SensorLog l) {
        if (l.getUser() != null) return l.getUser().getName();
        if (l.getSession() != null && l.getSession().getUser() != null) {
            return l.getSession().getUser().getName();
        }
        return "Sistem / Umum";
    }

    private static SensorLog firstWithValue(List<SensorLog> descLogs, String sensorType) {
        for (SensorLog l : descLogs) {
            if (extractSensorValue(l, sensorType) != null) return l;
        }
        return null;
    }

    public static Double extractSensorValue(SensorLog l, String sensorType) {
        return switch (sensorType) {
            case "bpm" -> l.getBpm() != null ? l.getBpm().doubleValue() : null;
            case "rpm" -> l.getRpm();
            case "weight" -> l.getWeightKg();
            default -> null;
        };
    }

    public static String unitFor(String sensorType) {
        return switch (sensorType) {
            case "bpm" -> "BPM";
            case "rpm" -> "RPM";
            case "weight" -> "kg";
            default -> "";
        };
    }

    public static String labelFor(String sensorType) {
        return switch (sensorType) {
            case "bpm" -> "Detak Jantung (BPM)";
            case "rpm" -> "Kecepatan Kayuhan (RPM)";
            case "weight" -> "Berat Badan / Beban (Weight)";
            default -> sensorType;
        };
    }

    private static String evaluateBpmStatus(Integer bpm, int threshold) {
        if (bpm == null) return "NO_DATA";
        if (bpm > threshold) return "CRITICAL";
        if (bpm >= Math.max(80, threshold - 15)) return "WARNING";
        return "NORMAL";
    }

    private static String evaluateWeightStatus(Double weightKg, double maxWeightKg) {
        if (weightKg == null) return "NO_DATA";
        if (weightKg > maxWeightKg) return "WARNING";
        return "NORMAL";
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }
}
