package com.nganu.delivery_dash.config;

import com.nganu.delivery_dash.entity.Admin;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.AdminRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.PasswordService;
import com.nganu.delivery_dash.service.RfidScanService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.List;

@Slf4j
@Component
@RequiredArgsConstructor
public class DatabaseSeeder implements CommandLineRunner {

    private final AdminRepository adminRepository;
    private final UserRepository userRepository;
    private final PasswordService passwordService;

    @Override
    public void run(String... args) {
        seedAdmins();
        seedUsers();
    }

    private void seedAdmins() {
        if (adminRepository.count() > 0) {
            return;
        }

        Admin defaultAdmin = Admin.builder()
                .name("Administrator DeliveryDash")
                .email("admin@deliverydash.com")
                .password(passwordService.hash("admin123"))
                .rfidUid("RFID-ADMIN-01")
                .isActive(true)
                .build();

        adminRepository.save(defaultAdmin);
        log.info("DatabaseSeeder: Akun Admin default berhasil dibuat (admin@deliverydash.com)");
    }

    private void seedUsers() {
        List<DefaultUserSeed> defaults = List.of(
                new DefaultUserSeed(
                        "Mas Ogi",
                        "ogi@anu.com",
                        "ogi123",
                        "982C69E7",
                        LocalDate.of(2004, 5, 15),
                        "L",
                        65.0,
                        172.0,
                        198),
                new DefaultUserSeed(
                        "Mas Jodi",
                        "jodi@deliverydash.com",
                        "user123",
                        "RFID-USER-02",
                        LocalDate.of(2002, 8, 12),
                        "L",
                        68.0,
                        174.0,
                        196),
                new DefaultUserSeed(
                        "Siti Aminah",
                        "siti@deliverydash.com",
                        "user123",
                        "RFID-USER-03",
                        LocalDate.of(2003, 9, 20),
                        "P",
                        54.0,
                        160.0,
                        197));

        int created = 0;
        for (DefaultUserSeed seed : defaults) {
            if (userRepository.findByEmail(seed.email()).isPresent()) {
                continue;
            }

            String normalizedUid = RfidScanService.normalize(seed.rfidUid());
            if (normalizedUid == null
                    || userRepository.findByRfidUid(normalizedUid).isPresent()
                    || adminRepository.findByRfidUid(normalizedUid).isPresent()) {
                log.warn("DatabaseSeeder: RFID UID {} dilewati untuk {} karena tidak valid atau sudah dipakai.",
                        RfidScanService.mask(normalizedUid), seed.email());
                continue;
            }

            User user = User.builder()
                    .name(seed.name())
                    .email(seed.email())
                    .password(passwordService.hash(seed.rawPassword()))
                    .rfidUid(normalizedUid)
                    .birthDate(seed.birthDate())
                    .gender(seed.gender())
                    .weightKg(seed.weightKg())
                    .heightCm(seed.heightCm())
                    .maxHr(seed.maxHr())
                    .isActive(true)
                    .build();

            userRepository.save(user);
            created++;
        }

        if (created > 0) {
            log.info("DatabaseSeeder: {} akun User default berhasil dibuat.", created);
        }
    }

    private record DefaultUserSeed(
            String name,
            String email,
            String rawPassword,
            String rfidUid,
            LocalDate birthDate,
            String gender,
            double weightKg,
            double heightCm,
            int maxHr) {
    }
}