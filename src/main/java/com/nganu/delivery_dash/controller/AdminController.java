package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.request.AssignRfidRequest;
import com.nganu.delivery_dash.dto.request.CreateUserRequest;
import com.nganu.delivery_dash.dto.response.RfidScanWithUidResponse;
import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.dto.response.UserProfileResponse;
import com.nganu.delivery_dash.entity.SystemLog;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.mqtt.MqttTestListener;
import com.nganu.delivery_dash.repository.AdminRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.SystemLogRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.security.PasswordService;
import com.nganu.delivery_dash.service.RfidScanService;
import com.nganu.delivery_dash.service.SessionService;
import com.nganu.delivery_dash.service.SystemLogService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Endpoint dashboard admin. Seluruh /api/admin/** hanya untuk token role ADMIN (AuthInterceptor). */
@RestController
@RequestMapping("/api/admin")
@RequiredArgsConstructor
public class AdminController {

    private final UserRepository userRepository;
    private final AdminRepository adminRepository;
    private final SessionRepository sessionRepository;
    private final SystemLogRepository systemLogRepository;
    private final SessionService sessionService;
    private final MqttTestListener mqttListener;
    private final RfidScanService rfidScanService;
    private final SystemLogService systemLogService;
    private final PasswordService passwordService;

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

    /** Tambah akun user baru dari panel admin. */
    @PostMapping("/users")
    @Transactional
    public ResponseEntity<UserProfileResponse> createUser(@Valid @RequestBody CreateUserRequest request) {
        String name = request.getName().trim();
        String email = request.getEmail().trim().toLowerCase(Locale.ROOT);
        if (name.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Nama tidak boleh kosong");
        }
        if (userRepository.findByEmail(email).isPresent() || adminRepository.findByEmail(email).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email sudah terdaftar");
        }

        User user = User.builder()
                .name(name)
                .email(email)
                .password(passwordService.hash(request.getPassword()))
                .isActive(true)
                .build();

        User saved = userRepository.save(user);
        systemLogService.record("ADMIN_USER_CREATE", "Admin menambahkan user baru: " + saved.getName() + " (" + saved.getEmail() + ")");
        return ResponseEntity.status(HttpStatus.CREATED).body(UserProfileResponse.from(saved));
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

    /** Scan RFID terbaru untuk mode daftar kartu (UID lengkap). */
    @GetMapping("/rfid/latest")
    public ResponseEntity<RfidScanWithUidResponse> latestRfidScan(@RequestParam(defaultValue = "0") long after) {
        return rfidScanService.latestForAdmin(after)
                .map(scan -> ResponseEntity.ok(RfidScanWithUidResponse.from(scan)))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    /** Daftarkan / ganti kartu RFID milik user. */
    @PutMapping("/users/{userId}/rfid")
    @Transactional
    public UserProfileResponse assignRfid(@PathVariable Long userId, @Valid @RequestBody AssignRfidRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));

        String uid = RfidScanService.normalize(request.getRfidUid());
        if (uid == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "rfidUid tidak valid");
        }

        userRepository.findByRfidUid(uid)
                .filter(other -> !other.getUserId().equals(userId))
                .ifPresent(other -> {
                    throw new ResponseStatusException(HttpStatus.CONFLICT, "Kartu RFID sudah dipakai user lain");
                });
        if (adminRepository.findByRfidUid(uid).isPresent()) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Kartu RFID sudah dipakai admin");
        }

        user.setRfidUid(uid);
        User saved = userRepository.save(user);
        systemLogService.record(SystemLogService.RFID_ASSIGN,
                "UID " + RfidScanService.mask(uid) + " didaftarkan ke user #" + userId);
        return UserProfileResponse.from(saved);
    }

    /** Lepas kartu RFID dari user. */
    @DeleteMapping("/users/{userId}/rfid")
    @Transactional
    public UserProfileResponse clearRfid(@PathVariable Long userId) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
        user.setRfidUid(null);
        User saved = userRepository.save(user);
        systemLogService.record(SystemLogService.RFID_CLEAR, "Kartu RFID dilepas dari user #" + userId);
        return UserProfileResponse.from(saved);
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
