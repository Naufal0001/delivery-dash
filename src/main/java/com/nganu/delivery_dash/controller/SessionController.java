package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.response.ChartDataResponse;
import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.service.GameApiService;
import com.nganu.delivery_dash.service.CalorieService;
import com.nganu.delivery_dash.service.SessionService;
import com.nganu.delivery_dash.service.SensorPreview;
import com.nganu.delivery_dash.service.RollerMotion;
import com.nganu.delivery_dash.service.ControlService;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Endpoint sesi untuk web dashboard. Semua butuh token (lihat WebConfig);
 * identitas user diambil dari token, BUKAN dari body request.
 */
@RestController
@RequestMapping("/api/sessions")
@RequiredArgsConstructor
public class SessionController {

    private final SessionRepository sessionRepository;
    private final UserRepository userRepository;
    private final SessionService sessionService;
    private final RollerMotion motion;
    private final GameApiService gameApiService;
    private final ControlService controlService;

    private final CalorieService calories;

    public record RideEstimate(String method, Long durationSec) {}

    @GetMapping("/calorie-estimate")
    public RideEstimate estimate(AuthPrincipal me, @RequestParam double targetKcal, @RequestParam int bpm) {
        if (!me.isUser()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        if (!Double.isFinite(targetKcal) || targetKcal <= 0 || targetKcal > 10000) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Target kalori tidak valid");
        }
        if (!CalorieService.validBpm(bpm)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "BPM harus 90–200");
        }
        User user = userRepository.findById(me.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
        var rate = calories.keytel(user, user.getWeightKg(), bpm);
        Long seconds = rate.kcalPerMinute() == null ? null : (long) Math.ceil(targetKcal * 60 / rate.kcalPerMinute());
        return new RideEstimate(rate.method(), seconds);
    }

    @GetMapping("/monitor")
    public Map<String, Object> monitor(AuthPrincipal me) {
        if (!me.isUser() && !me.isAdmin()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        var settings = controlService.getOrCreateSetting();
        return Map.of("snapshot", sessionService.monitor(me),
                "rpmThreshold", motion.highRpmThreshold(),
                "bpmThreshold", settings.getBpmThreshold(), "maxWeightKg", settings.getMaxWeightKg());
    }

    @GetMapping("/preview")
    public SensorPreview.Snapshot preview(AuthPrincipal me) {
        if (!me.isUser()) throw new ResponseStatusException(HttpStatus.FORBIDDEN);
        return sessionService.preview(me.id());
    }

    // Tanpa @Transactional: kunci di SessionService harus dilepas SETELAH data commit
    @PostMapping("/start")
    public Map<String, Object> startSession(AuthPrincipal me) {
        if (!me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya akun USER yang bisa memulai sesi");
        }
        User user = userRepository.findById(me.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
        if (Boolean.FALSE.equals(user.getIsActive())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Akun pengguna tidak aktif");
        }
        SessionService.StartResult result = sessionService.startSession(user, "WEB");
        Session saved = result.session();

        Map<String, Object> response = new LinkedHashMap<>();
        response.put("sessionId", saved.getSessionId());
        response.put("status", saved.getStatus());
        response.put("startTime", saved.getStartTime());
        response.put("resumed", result.resumed());
        response.put("weightKg", saved.getWeightKg());
        return response;
    }

    /** Sesi aktif milik user yang login, untuk memulihkan dashboard setelah refresh. */
    @GetMapping("/active")
    public Map<String, Object> activeSession(AuthPrincipal me) {
        Map<String, Object> response = new LinkedHashMap<>();
        SessionSummaryResponse active = me.isUser()
                ? sessionService.findActiveForUser(me.id()).map(sessionService::buildLiveSummary).orElse(null)
                : null;
        response.put("active", active != null);
        response.put("session", active);
        return response;
    }

    @PostMapping("/{sessionId}/stop")
    public SessionSummaryResponse stopSession(@PathVariable Long sessionId, AuthPrincipal me) {
        return SessionSummaryResponse.from(sessionService.finishFromWeb(sessionId, me));
    }

    /** Riwayat sesi milik user yang login (terbaru dulu). */
    @GetMapping("/history")
    public List<SessionSummaryResponse> history(AuthPrincipal me,
            @RequestParam(defaultValue = "50") int limit) {
        if (!me.isUser()) {
            return List.of();
        }
        int size = Math.max(1, Math.min(limit, 200));
        return sessionRepository
                .findByUser_UserIdAndStatusNotOrderByStartTimeDesc(me.id(), SessionService.ACTIVE, PageRequest.of(0, size))
                .stream().map(SessionSummaryResponse::from).toList();
    }

    @GetMapping("/{sessionId}/latest")
    public Map<String, Object> getLatestTelemetry(@PathVariable Long sessionId, AuthPrincipal me) {
        Session session = requireAccess(sessionId, me);
        return sessionService.buildLatestTelemetry(session);
    }

    @GetMapping("/{sessionId}/chart")
    public ChartDataResponse chart(@PathVariable Long sessionId, AuthPrincipal me) {
        requireAccess(sessionId, me);
        return gameApiService.getChartData(sessionId);
    }

    /** Hanya pemilik sesi atau admin. */
    private Session requireAccess(Long sessionId, AuthPrincipal me) {
        Session session = sessionRepository.findByIdWithUser(sessionId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Sesi tidak ditemukan"));
        if (!me.isAdmin() && !session.getUser().getUserId().equals(me.id())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Sesi ini bukan milik Anda");
        }
        return session;
    }
}
