package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.request.ManualLoginRequest;
import com.nganu.delivery_dash.dto.request.RfidAuthRequest;
import com.nganu.delivery_dash.dto.response.LoginResponse;
import com.nganu.delivery_dash.entity.Admin;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.AdminRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.PasswordService;
import com.nganu.delivery_dash.security.TokenService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.Locale;
import java.util.Optional;

@Slf4j
@Service
@RequiredArgsConstructor
public class AuthService {

    private static final String INVALID_CREDENTIALS = "Email atau password salah";

    private final AdminRepository adminRepository;
    private final UserRepository userRepository;
    private final PasswordService passwordService;
    private final TokenService tokenService;

    /**
     * Login Manual Satu Pintu (Email & Password) untuk Admin dan User.
     */
    public LoginResponse loginManual(ManualLoginRequest request) {
        String email = request.getEmail().trim().toLowerCase();
        String password = request.getPassword();

        // 1. Cek di tabel Admins terlebih dahulu
        Optional<Admin> adminOpt = adminRepository.findByEmail(email);
        if (adminOpt.isPresent()) {
            Admin admin = adminOpt.get();
            if (!passwordService.matches(password, admin.getPassword())) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS);
            }
            ensureActive(admin.getIsActive(), "Akun admin dinonaktifkan");
            upgradeLegacyPassword(admin, password);
            return buildAdminLoginResponse(admin, "Login Admin berhasil");
        }

        // 2. Jika bukan Admin, cek di tabel Users
        User user = userRepository.findByEmail(email).orElse(null);
        if (user == null || !passwordService.matches(password, user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, INVALID_CREDENTIALS);
        }
        ensureActive(user.getIsActive(), "Akun pengguna tidak aktif");
        upgradeLegacyPassword(user, password);
        return buildUserLoginResponse(user, "Login berhasil");
    }

    /**
     * Login Opsional via RFID untuk Web Dashboard (Admin maupun User).
     */
    public LoginResponse loginWithRfid(RfidAuthRequest request) {
        String uid = RfidScanService.normalize(request.getRfidUid());
        if (uid == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "UID RFID tidak valid");
        }

        Optional<Admin> adminOpt = adminRepository.findByRfidUid(uid);
        if (adminOpt.isPresent()) {
            Admin admin = adminOpt.get();
            ensureActive(admin.getIsActive(), "Akun admin dinonaktifkan");
            return buildAdminLoginResponse(admin, "Login RFID Admin berhasil");
        }

        User user = userRepository.findByRfidUid(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Kartu RFID tidak terdaftar"));
        ensureActive(user.getIsActive(), "Akun pengguna tidak aktif");
        return buildUserLoginResponse(user, "Login RFID berhasil");
    }

    /**
     * Login RFID otomatis dari scan MQTT. Hanya untuk user; admin tetap login manual.
     */
    public LoginResponse loginWithRfidUidForUser(String rawUid) {
        String uid = rawUid == null ? "" : rawUid.trim().toUpperCase(Locale.ROOT);
        if (uid.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Kartu RFID tidak terdaftar");
        }
        User user = userRepository.findByRfidUid(uid)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Kartu RFID tidak terdaftar"));
        ensureActive(user.getIsActive(), "Akun pengguna tidak aktif");
        return buildUserLoginResponse(user, "Login RFID berhasil");
    }

    private static void ensureActive(Boolean isActive, String message) {
        if (Boolean.FALSE.equals(isActive)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, message);
        }
    }

    /** Password lama (plain-text) langsung diganti hash BCrypt setelah login berhasil. */
    private void upgradeLegacyPassword(Admin admin, String rawPassword) {
        if (!passwordService.isHashed(admin.getPassword())) {
            admin.setPassword(passwordService.hash(rawPassword));
            adminRepository.save(admin);
            log.info("[auth] password admin {} di-upgrade ke BCrypt", admin.getAdminId());
        }
    }

    private void upgradeLegacyPassword(User user, String rawPassword) {
        if (!passwordService.isHashed(user.getPassword())) {
            user.setPassword(passwordService.hash(rawPassword));
            userRepository.save(user);
            log.info("[auth] password user {} di-upgrade ke BCrypt", user.getUserId());
        }
    }

    private LoginResponse buildAdminLoginResponse(Admin admin, String message) {
        return LoginResponse.builder()
                .id(admin.getAdminId())
                .name(admin.getName())
                .email(admin.getEmail())
                .role("ADMIN")
                .token(tokenService.issue(admin.getAdminId(), "ADMIN"))
                .message(message)
                .build();
    }

    private LoginResponse buildUserLoginResponse(User user, String message) {
        return LoginResponse.builder()
                .id(user.getUserId())
                .name(user.getName())
                .email(user.getEmail())
                .role("USER")
                .weightKg(user.getWeightKg())
                .heightCm(user.getHeightCm())
                .birthDate(user.getBirthDate())
                .gender(user.getGender())
                .token(tokenService.issue(user.getUserId(), "USER"))
                .message(message)
                .build();
    }
}
