package com.nganu.delivery_dash;

import com.nganu.delivery_dash.config.DatabaseSeeder;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.service.RfidScanService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
class DatabaseSeederIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired RfidScanService rfidScanService;
    @Autowired DatabaseSeeder databaseSeeder;

    @Test
    void seedsThreeUsersWithUniqueRfidAndKeepsMasOgiUnchanged() throws Exception {
        List<User> users = userRepository.findAll();
        assertThat(users).hasSize(3);
        assertThat(users).extracting(User::getEmail)
                .containsExactlyInAnyOrder("ogi@anu.com", "jody@anu.com", "naubi@anu.com");

        assertThat(userRepository.findByEmail("jody@anu.com").orElseThrow().getRfidUid()).isEqualTo("D33D8981");
        assertThat(userRepository.findByEmail("naubi@anu.com").orElseThrow().getRfidUid()).isEqualTo("D3422F52");

        User masOgi = userRepository.findByEmail("ogi@anu.com").orElseThrow();
        assertThat(masOgi.getName()).isEqualTo("Mas Ogi");
        assertThat(masOgi.getRfidUid()).isEqualTo("982C69E7");
        assertThat(masOgi.getBirthDate()).isEqualTo(LocalDate.of(2004, 5, 15));
        assertThat(masOgi.getGender()).isEqualTo("L");
        assertThat(masOgi.getWeightKg()).isEqualTo(65.0);
        assertThat(masOgi.getHeightCm()).isEqualTo(172.0);
        assertThat(masOgi.getMaxHr()).isEqualTo(198);
        assertThat(masOgi.getIsActive()).isTrue();

        Set<String> distinctUids = users.stream()
                .map(User::getRfidUid)
                .collect(Collectors.toSet());
        assertThat(distinctUids).hasSize(3).allSatisfy(uid -> assertThat(uid).isNotBlank());

        for (User user : users) {
            long scanId = rfidScanService.record(user.getRfidUid());
            assertThat(scanId).isPositive();

            mvc.perform(post("/api/auth/rfid/claim")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"scanId\":" + scanId + "}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.email").value(user.getEmail()))
                    .andExpect(jsonPath("$.role").value("USER"))
                    .andExpect(jsonPath("$.token").isNotEmpty());
        }

        // Menjalankan seeder ulang harus idempoten dan tidak mengubah Mas Ogi.
        databaseSeeder.run();
        assertThat(userRepository.count()).isEqualTo(3);

        User ogiAfter = userRepository.findByEmail("ogi@anu.com").orElseThrow();
        assertThat(ogiAfter.getUserId()).isEqualTo(masOgi.getUserId());
        assertThat(ogiAfter.getName()).isEqualTo("Mas Ogi");
        assertThat(ogiAfter.getRfidUid()).isEqualTo("982C69E7");
        assertThat(ogiAfter.getBirthDate()).isEqualTo(LocalDate.of(2004, 5, 15));
        assertThat(ogiAfter.getGender()).isEqualTo("L");
        assertThat(ogiAfter.getWeightKg()).isEqualTo(65.0);
        assertThat(ogiAfter.getHeightCm()).isEqualTo(172.0);
        assertThat(ogiAfter.getMaxHr()).isEqualTo(198);
        assertThat(ogiAfter.getIsActive()).isTrue();
    }
}
