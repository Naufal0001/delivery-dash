package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.request.AdminUserCreateRequest;
import com.nganu.delivery_dash.dto.request.AdminUserUpdateRequest;
import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.dto.response.UserProfileResponse;
import com.nganu.delivery_dash.entity.SystemLog;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.mqtt.MqttTestListener;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.SystemLogRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.service.AdminUserService;
import com.nganu.delivery_dash.service.SessionService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Endpoint dashboard admin. Seluruh /api/admin/** hanya untuk token role ADMIN (AuthInterceptor). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserRepository userRepository;
    private final SessionRepository sessionRepository;
    private final SystemLogRepository systemLogRepository;
    private final SessionService sessionService;
    private final AdminUserService adminUserService;
    private final MqttTestListener mqttListener;

    @GetMapping("/overview")
    public Map<String, Object> overview() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("totalUsers", userRepository.count());
        m.put("totalSessions", sessionRepository.count());
        m.put("completedSessions", sessionRepository.countByStatus(SessionService.COMPLETED));
        m.put("abandonedSessions", sessionRepository.countByStatus(SessionService.ABANDONED));
        m.put("activeSession", sessionRepository.findActiveWithUser().stream()
                .findFirst().map(SessionSummaryResponse::from).orElse(null));
        m.put("mqtt", mqttListener.snapshot());
        return m;
    }

    @GetMapping("/users")
    public List<UserProfileResponse> users() {
        return userRepository.findAll(Sort.by("name")).stream().map(UserProfileResponse::from).toList();
    }

    /** Tambah akun rider baru. */
    @PostMapping("/users")
    @ResponseStatus(HttpStatus.CREATED)
    public UserProfileResponse createUser(@Valid @RequestBody AdminUserCreateRequest req) {
        return adminUserService.create(req);
    }

    /** Ubah data akun rider. Password hanya diganti jika field password diisi. */
    @PutMapping("/users/{userId}")
    public UserProfileResponse updateUser(@PathVariable Long userId,
            @Valid @RequestBody AdminUserUpdateRequest req) {
        return adminUserService.update(userId, req);
    }

    /** Hapus akun rider. Ditolak (409) bila akun sudah punya riwayat sesi. */
    @DeleteMapping("/users/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteUser(@PathVariable Long userId) {
        adminUserService.delete(userId);
    }

    /** Aktif/nonaktifkan akun user. Body: {"isActive": true|false} */
    @PutMapping("/users/{userId}/active")
    @Transactional
    public UserProfileResponse setActive(@PathVariable Long userId, @RequestBody Map<String, Boolean> body) {
        Boolean active = body.get("isActive");
        if (active == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "isActive wajib diisi");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
        user.setIsActive(active);
        return UserProfileResponse.from(userRepository.save(user));
    }

    @GetMapping("/sessions")
    public List<SessionSummaryResponse> sessions(@RequestParam(defaultValue = "50") int limit) {
        int size = Math.max(1, Math.min(limit, 200));
        return sessionRepository.findAllByOrderByStartTimeDesc(PageRequest.of(0, size))
                .stream().map(SessionSummaryResponse::from).toList();
    }

    /** Paksa akhiri sesi (misal user lupa menekan Stop dan sepeda mau dipakai orang lain). */
    @PostMapping("/sessions/{sessionId}/stop")
    public SessionSummaryResponse forceStop(@PathVariable Long sessionId, AuthPrincipal me) {
        return SessionSummaryResponse.from(sessionService.finishFromWeb(sessionId, me));
    }

    @GetMapping("/system-logs")
    public List<SystemLog> systemLogs(@RequestParam(defaultValue = "50") int limit) {
        int size = Math.max(1, Math.min(limit, 200));
        return systemLogRepository.findAllByOrderByTimestampDesc(PageRequest.of(0, size));
    }
}
