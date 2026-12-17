package com.nganu.delivery_dash;

import com.jayway.jsonpath.JsonPath;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.service.RfidScanService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class RfidFlowIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired RfidScanService rfidScanService;
    @Autowired UserRepository userRepository;

    private String login(String email, String password) throws Exception {
        String body = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"" + email + "\",\"password\":\"" + password + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(body, "$.token");
    }

    private static String bearer(String token) {
        return "Bearer " + token;
    }

    private Long userId(String email) {
        return userRepository.findByEmail(email).orElseThrow().getUserId();
    }

    @Test
    void scanCanBeClaimedOnceByRegisteredUser() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");
        Long sitiId = userId("siti@deliverydash.com");

        long scanId = rfidScanService.record("A1B2C3D4");
        assertThat(scanId).isPositive();

        // Halaman login hanya menerima scanId, bukan UID.
        String latest = mvc.perform(get("/api/auth/rfid/latest").param("after", String.valueOf(scanId - 1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scanId").value(scanId))
                .andReturn().getResponse().getContentAsString();
        assertThat(latest).doesNotContain("A1B2C3D4");

        // Admin bisa melihat UID lengkap untuk didaftarkan.
        mvc.perform(get("/api/admin/rfid/latest").header("Authorization", bearer(admin))
                        .param("after", String.valueOf(scanId - 1)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rfidUid").value("A1B2C3D4"));

        // Ganti/daftarkan kartu ke Siti.
        mvc.perform(put("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\" a1b2c3d4 \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rfidUid").value("A1B2C3D4"))
                .andExpect(jsonPath("$.hasRfid").value(true));

        // Claim pertama sukses, claim kedua ditolak.
        mvc.perform(post("/api/auth/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + scanId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.role").value("USER"))
                .andExpect(jsonPath("$.email").value("siti@deliverydash.com"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        mvc.perform(post("/api/auth/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + scanId + "}"))
                .andExpect(status().isConflict());

        // Bersihkan agar test lain tidak terpengaruh.
        mvc.perform(delete("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasRfid").value(false))
                .andExpect(jsonPath("$.rfidUid").doesNotExist());

        // Kembalikan RFID bawaan Siti agar state konteks bersama tetap bersih.
        mvc.perform(put("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"RFID-USER-03\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rfidUid").value("RFID-USER-03"))
                .andExpect(jsonPath("$.hasRfid").value(true));
    }

    @Test
    void duplicateRfidIsRejectedAndClearWorks() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");
        Long sitiId = userId("siti@deliverydash.com");
        Long ogiId = userId("ogi@anu.com");

        mvc.perform(put("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"DEADBEEF\"}"))
                .andExpect(status().isOk());

        mvc.perform(put("/api/admin/users/" + ogiId + "/rfid")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"DEADBEEF\"}"))
                .andExpect(status().isConflict());

        mvc.perform(delete("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.hasRfid").value(false));

        mvc.perform(put("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"RFID-USER-03\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rfidUid").value("RFID-USER-03"));
    }

    @Test
    void adminRfidEndpointsRequireAdminToken() throws Exception {
        mvc.perform(get("/api/admin/rfid/latest")).andExpect(status().isUnauthorized());

        String userToken = login("ogi@anu.com", "ogi123");
        mvc.perform(get("/api/admin/rfid/latest").header("Authorization", bearer(userToken)))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/users/1/rfid").header("Authorization", bearer(userToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"CAFEBABE\"}"))
                .andExpect(status().isForbidden());
    }
}
