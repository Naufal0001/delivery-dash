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
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.TokenService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.List;

@Service
@RequiredArgsConstructor
public class GameApiService {

        /** Batas titik grafik; sesi panjang di-downsample agar respons tetap ringan. */
        static final int MAX_CHART_POINTS = 600;
        private static final DateTimeFormatter TIME = DateTimeFormatter.ofPattern("HH:mm:ss");

        private final UserRepository userRepository;
        private final SensorLogRepository sensorLogRepository;
        private final SessionService sessionService;
        private final TokenService tokenService;

        // --- TUGAS 1: AUTENTIKASI RFID ---
        // Tanpa @Transactional: kunci di SessionService harus dilepas SETELAH data commit
        public AuthResponse authenticateAndStartSession(RfidAuthRequest request) {
                User user = userRepository.findByRfidUid(request.getRfidUid().trim())
                                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                                                "RFID tidak terdaftar"));
                if (Boolean.FALSE.equals(user.getIsActive())) {
                        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Akun tidak aktif");
                }
                // Satu pintu yang sama dengan login web: tidak menimpa sesi user lain (409)
                SessionService.StartResult result = sessionService.startSession(user, "RFID");
                Session savedSession = result.session();
                return AuthResponse.builder()
                                .userId(user.getUserId())
                                .name(user.getName())
                                .sessionId(savedSession.getSessionId())
                                .gameToken(tokenService.issueGame(user.getUserId(), savedSession.getSessionId()))
                                .message(result.resumed() ? "Sesi sudah aktif, dilanjutkan"
                                                : "Login berhasil, sesi permainan dimulai")
                                .build();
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
                for (int i = 0; i < logs.size(); i += step) {
                        SensorLog l = logs.get(i);
                        labels.add(l.getRecordedAt() != null ? l.getRecordedAt().format(TIME) : "-");
                        bpmData.add(l.getBpm());
                        rpmData.add(l.getRpm());
                }
                return ChartDataResponse.builder()
                                .labels(labels)
                                .bpmData(bpmData)
                                .rpmData(rpmData)
                                .build();
        }
}
