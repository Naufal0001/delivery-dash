package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.SystemLog;
import com.nganu.delivery_dash.repository.SystemLogRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

/**
 * Mencatat kejadian penting sistem (putus MQTT, data sensor tidak valid, sesi ditinggalkan)
 * ke tabel system_logs agar bisa dipantau admin. Gagal mencatat tidak boleh menggagalkan proses utama.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class SystemLogService {

    public static final String MQTT_DISCONNECT = "MQTT_DISCONNECT";
    public static final String MQTT_CONNECTED = "MQTT_CONNECTED";
    public static final String MASTER_STATUS = "MASTER_STATUS";
    public static final String TELEMETRY_INVALID = "TELEMETRY_INVALID";
    public static final String SESSION_ABANDONED = "SESSION_ABANDONED";
    public static final String RFID_ASSIGN = "RFID_ASSIGN";
    public static final String RFID_CLEAR = "RFID_CLEAR";
    public static final String CONTROL_COMMAND = "CONTROL_COMMAND";
    public static final String CONTROL_AUTO = "CONTROL_AUTO";
    public static final String DATA_IMPORT = "DATA_IMPORT";
    public static final String DATA_RETENTION = "DATA_RETENTION";

    private final SystemLogRepository systemLogRepository;

    public void record(String type, String message) {
        try {
            systemLogRepository.save(SystemLog.builder()
                    .errorType(type)
                    .message(message == null ? "-" : message)
                    .build());
        } catch (RuntimeException e) {
            log.warn("[system-log] gagal mencatat {}: {}", type, e.getMessage());
        }
    }
}
