package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.dto.request.AdminUserCreateRequest;
import com.nganu.delivery_dash.dto.request.AdminUserUpdateRequest;
import com.nganu.delivery_dash.dto.response.UserProfileResponse;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.PasswordService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDate;
import java.time.Period;
import java.util.Optional;

/** Operasi CRUD akun rider yang dilakukan admin dari dashboard. */
@Service
@RequiredArgsConstructor
public class AdminUserService {

    private final UserRepository userRepository;
    private final SessionRepository sessionRepository;
    private final PasswordService passwordService;

    @Transactional
    public UserProfileResponse create(AdminUserCreateRequest req) {
        String email = normalizeEmail(req.getEmail());
        ensureEmailAvailable(email, null);
        String rfidUid = normalizeRfid(req.getRfidUid());
        ensureRfidAvailable(rfidUid, null);

        User user = User.builder()
                .name(req.getName().trim())
                .email(email)
                .password(passwordService.hash(req.getPassword()))
                .rfidUid(rfidUid)
                .birthDate(req.getBirthDate())
                .gender(normalizeGender(req.getGender()))
                .weightKg(req.getWeightKg())
                .heightCm(req.getHeightCm())
                .maxHr(estimateMaxHr(req.getBirthDate()))
                .isActive(req.getIsActive() == null || req.getIsActive())
                .build();

        return UserProfileResponse.from(userRepository.save(user));
    }

    @Transactional
    public UserProfileResponse update(Long userId, AdminUserUpdateRequest req) {
        User user = load(userId);
        String email = normalizeEmail(req.getEmail());
        ensureEmailAvailable(email, userId);
        String rfidUid = normalizeRfid(req.getRfidUid());
        ensureRfidAvailable(rfidUid, userId);

        user.setName(req.getName().trim());
        user.setEmail(email);
        user.setRfidUid(rfidUid);
        user.setBirthDate(req.getBirthDate());
        user.setGender(normalizeGender(req.getGender()));
        user.setWeightKg(req.getWeightKg());
        user.setHeightCm(req.getHeightCm());
        user.setMaxHr(estimateMaxHr(req.getBirthDate()));
        if (req.getIsActive() != null) {
            user.setIsActive(req.getIsActive());
        }
        if (req.getPassword() != null && !req.getPassword().isBlank()) {
            if (req.getPassword().length() < 6) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password minimal 6 karakter");
            }
            user.setPassword(passwordService.hash(req.getPassword()));
        }

        return UserProfileResponse.from(userRepository.save(user));
    }

    /** Hapus permanen hanya jika user belum punya riwayat sesi (foreign key). */
    @Transactional
    public void delete(Long userId) {
        User user = load(userId);
        long sessions = sessionRepository.countByUser_UserId(userId);
        if (sessions > 0) {
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "User punya " + sessions + " riwayat sesi sehingga tidak bisa dihapus. Nonaktifkan akunnya saja.");
        }
        userRepository.delete(user);
    }

    private User load(Long userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
    }

    private void ensureEmailAvailable(String email, Long exceptUserId) {
        Optional<User> existing = userRepository.findByEmail(email);
        if (existing.isPresent() && !existing.get().getUserId().equals(exceptUserId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Email sudah dipakai user lain");
        }
    }

    private void ensureRfidAvailable(String rfidUid, Long exceptUserId) {
        if (rfidUid == null) {
            return;
        }
        Optional<User> existing = userRepository.findByRfidUid(rfidUid);
        if (existing.isPresent() && !existing.get().getUserId().equals(exceptUserId)) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "Kartu RFID sudah terdaftar di user lain");
        }
    }

    private static String normalizeEmail(String email) {
        return email.trim().toLowerCase();
    }

    private static String normalizeRfid(String rfidUid) {
        if (rfidUid == null || rfidUid.isBlank()) {
            return null;
        }
        return rfidUid.trim();
    }

    private static String normalizeGender(String gender) {
        return gender == null || gender.isBlank() ? null : gender.trim();
    }

    /** Perkiraan detak jantung maksimal (Tanaka): 208 - 0.7 x umur. */
    private static Integer estimateMaxHr(LocalDate birthDate) {
        if (birthDate == null) {
            return null;
        }
        int age = Period.between(birthDate, LocalDate.now()).getYears();
        return (int) Math.round(208 - 0.7 * age);
    }
}
