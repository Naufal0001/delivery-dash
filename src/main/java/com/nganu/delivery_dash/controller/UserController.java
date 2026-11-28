~package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.request.ChangePasswordRequest;
import com.nganu.delivery_dash.dto.request.UpdateProfileRequest;
import com.nganu.delivery_dash.dto.response.ApiResponse;
import com.nganu.delivery_dash.dto.response.UserProfileResponse;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.security.PasswordService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/** Profil user yang sedang login (data disimpan di database, bukan localStorage). */
@RestController
@RequestMapping("/api/users/me")
@RequiredArgsConstructor
public class UserController {

    private final UserRepository userRepository;
    private final PasswordService passwordService;

    @GetMapping
    public UserProfileResponse me(AuthPrincipal me) {
        return UserProfileResponse.from(load(me));
    }

    @PutMapping
    @Transactional
    public UserProfileResponse update(AuthPrincipal me, @Valid @RequestBody UpdateProfileRequest req) {
        User user = load(me);
        user.setName(req.getName().trim());
        user.setBirthDate(req.getBirthDate());
        user.setGender(req.getGender());
        user.setWeightKg(req.getWeightKg());
        user.setHeightCm(req.getHeightCm());
        // Perkiraan detak jantung maksimal (Tanaka): 208 - 0.7 x umur
        if (req.getBirthDate() != null) {
            int age = java.time.Period.between(req.getBirthDate(), java.time.LocalDate.now()).getYears();
            user.setMaxHr((int) Math.round(208 - 0.7 * age));
        }
        return UserProfileResponse.from(userRepository.save(user));
    }

    @PutMapping("/password")
    @Transactional
    public ApiResponse changePassword(AuthPrincipal me, @Valid @RequestBody ChangePasswordRequest req) {
        User user = load(me);
        if (!passwordService.matches(req.getCurrentPassword(), user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password lama salah");
        }
        user.setPassword(passwordService.hash(req.getNewPassword()));
        userRepository.save(user);
        return ApiResponse.builder().success(true).message("Password berhasil diganti").build();
    }

    private User load(AuthPrincipal me) {
        if (!me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Endpoint ini khusus akun USER");
        }
        return userRepository.findById(me.id())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "User tidak ditemukan"));
    }
}
