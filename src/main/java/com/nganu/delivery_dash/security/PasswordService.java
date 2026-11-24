package com.nganu.delivery_dash.security;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

/**
 * Hash & verifikasi password memakai BCrypt.
 *
 * Kompatibel mundur: password lama yang masih tersimpan sebagai teks biasa (data seeder lama)
 * tetap bisa dipakai login satu kali, lalu langsung di-upgrade ke hash oleh AuthService.
 */
@Service
public class PasswordService {

    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    public String hash(String rawPassword) {
        return encoder.encode(rawPassword);
    }

    public boolean matches(String rawPassword, String storedPassword) {
        if (rawPassword == null || storedPassword == null) {
            return false;
        }
        if (isHashed(storedPassword)) {
            return encoder.matches(rawPassword, storedPassword);
        }
        // Data lama (plain-text)
        return java.security.MessageDigest.isEqual(
                rawPassword.getBytes(java.nio.charset.StandardCharsets.UTF_8),
                storedPassword.getBytes(java.nio.charset.StandardCharsets.UTF_8));
    }

    /** true jika password tersimpan sudah berupa hash BCrypt ($2a$, $2b$, $2y$). */
    public boolean isHashed(String storedPassword) {
        return storedPassword != null && storedPassword.matches("^\\$2[aby]\\$\\d{2}\\$.{53}$");
    }
}
