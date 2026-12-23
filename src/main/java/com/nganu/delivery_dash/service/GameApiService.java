package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.request.RfidAuthRequest;
import com.nganu.delivery_dash.dto.request.SessionEndRequest;
import com.nganu.delivery_dash.dto.response.ApiResponse;
import com.nganu.delivery_dash.dto.response.AuthResponse;
import com.nganu.delivery_dash.dto.response.ChartDataResponse;
import com.nganu.delivery_dash.entity.SensorLog;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.Duration;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@Service
@RequiredArgsConstructor
public class GameApiService {

        /** Batas titik grafik; sesi panjang di-downsample agar respons tetap ringan. */
        static final int MAX_CHART_POINTS = 600;
        private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm:ss");

        private final UserRepository userRepository;
        private final SessionRepository sessionRepository;
        private final SensorLogRepository sensorLogRepository;
        private final SessionService sessionService;
        private final RfidScanService rfidScanService;

        // --- TUGAS 1: AUTENTIKASI RFID ---
        // Tanpa @Transactional: kunci di SessionService harus dilepas SETELAH data commit
        public AuthResponse authenticateAndStartSession(RfidAuthRequest request, AuthPrincipal principal) {
                return startSessionForUid(request.getRfidUid(), principal == null ? "RFID" : "WEB", principal);
        }

        // --- TUGAS 1A: CLAIM SCAN RFID DARI MQTT (ALUR BACKEND -> UNITY) ---
        public AuthResponse claimRfidScan(long scanId) {
                RfidScanService.Scan scan = rfidScanService.claimForGame(scanId)
                                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                                                "Scan RFID tidak tersedia, sudah dipakai, atau kedaluwarsa"));
                return startSessionForUid(scan.uid(), "RFID-GAME", null);
        }

        private AuthResponse startSessionForUid(String rawUid, String source, AuthPrincipal principal) {
                String uid = RfidScanService.normalize(rawUid);
                if (uid == null) {
                        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "rfidUid tidak valid");
                }
                User user = userRepository.findByRfidUid(uid)
                                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                                                "RFID tidak terdaftar"));
                if (principal != null && (!principal.isUser() || !principal.id().equals(user.getUserId()))) {
                        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "RFID tidak sesuai dengan akun Anda");
                }
                if (Boolean.FALSE.equals(user.getIsActive())) {
                        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Akun tidak aktif");
                }
                // Satu pintu yang sama dengan login web: tidak menimpa sesi user lain (409)
                SessionService.StartResult result = sessionService.startSession(user, source);
                Session savedSession = result.session();
                return AuthResponse.builder()
                                .userId(user.getUserId())
                                .name(user.getName())
                                .sessionId(savedSession.getSessionId())
                                .startTime(savedSession.getStartTime())
                                .resumed(result.resumed())
                                .weightKg(savedSession.getWeightKg())
                                .maxHr(user.getMaxHr())
                                .message(result.resumed() ? "Sesi sudah aktif, dilanjutkan"
                                                : "Login berhasil, sesi permainan dimulai")
                                .build();
        }

        // --- TUGAS 1B: CEK SESI AKTIF (untuk sinkronisasi Unity <-> Web) ---
        public Map<String, Object> getActiveSession() {
                Optional<Session> active = sessionService.findCurrentActive();
                Map<String, Object> out = new LinkedHashMap<>();
                if (active.isEmpty()) {
                        out.put("active", false);
                        out.put("sessionId", null);
                        out.put("userId", null);
                        out.put("name", null);
                        out.put("weightKg", null);
                        out.put("maxHr", null);
                        out.put("startTime", null);
                        out.put("durationSec", null);
                        return out;
                }
                Session s = active.get();
                User u = s.getUser();
                long elapsed = s.getStartTime() != null
                                ? Math.max(0, Duration.between(s.getStartTime(), LocalDateTime.now()).getSeconds())
                                : 0;
                out.put("active", true);
                out.put("sessionId", s.getSessionId());
                out.put("userId", u.getUserId());
                out.put("name", u.getName());
                out.put("weightKg", s.getWeightKg());
                out.put("maxHr", u.getMaxHr());
                out.put("startTime", s.getStartTime());
                out.put("durationSec", (int) Math.min(Integer.MAX_VALUE, elapsed));
                return out;
        }

        // --- TUGAS 1C: TELEMETRY TERBARU SESI (opsional untuk Unity) ---
        public Map<String, Object> getLatestTelemetry(Long sessionId) {
                Session session = sessionRepository.findByIdWithUser(sessionId)
                                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesi tidak ditemukan"));
                return sessionService.buildLatestTelemetry(session);
        }

        // --- TUGAS 2: AKHIRI SESI DARI UNITY ---
        // Logika akhir sesi disatukan di SessionService (cek status + kunci baris + statistik sensor)
        public ApiResponse endSession(Long sessionId, SessionEndRequest request) {
                sessionService.finishFromGame(sessionId, request);
                return ApiResponse.builder()
                                .success(true)
                                .message("Sesi permainan berhasil disimpan dan diselesaikan.")
                                .build();
        }

        // --- TUGAS 3: DATA GRAFIK (dipakai Unity, dashboard user & admin) ---
        public ChartDataResponse getChartData(Long sessionId) {
                List<SensorLog> logs = sensorLogRepository.findBySession_SessionIdOrderByRecordedAtAsc(sessionId);
                int step = Math.max(1, (int) Math.ceil(logs.size() / (double) MAX_CHART_POINTS));

                List<String> labels = new ArrayList<>();
                List<Integer> bpmData = new ArrayList<>();
                List<Double> rpmData = new ArrayList<>();
                List<Double> weightData = new ArrayList<>();
                for (int i = 0; i < logs.size(); i += step) {
                        SensorLog l = logs.get(i);
                        labels.add(l.getRecordedAt() != null ? l.getRecordedAt().format(TIME) : "-");
                        bpmData.add(l.getBpm());
                        rpmData.add(l.getRpm());
                        weightData.add(l.getWeightKg());
                }
                return ChartDataResponse.builder()
                                .labels(labels)
                                .bpmData(bpmData)
                                .rpmData(rpmData)
                                .weightData(weightData)
                                .build();
        }
}
