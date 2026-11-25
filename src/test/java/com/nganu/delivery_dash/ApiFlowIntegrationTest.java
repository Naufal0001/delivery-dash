package com.nganu.delivery_dash;

import com.jayway.jsonpath.JsonPath;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.service.TelemetryService;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThan;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Alur end-to-end API dengan database H2: login -> mulai sesi -> telemetri MQTT -> stop -> riwayat.
 * Data awal dari DatabaseSeeder (ogi@anu.com/ogi123, siti@deliverydash.com/user123, admin).
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ApiFlowIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired TelemetryService telemetryService;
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

    @Test
    @Order(1)
    void passwordsAreHashedAndLoginWorks() throws Exception {
        assertThat(userRepository.findByEmail("ogi@anu.com").orElseThrow().getPassword()).startsWith("$2");

        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"ogi@anu.com\",\"password\":\"salah\"}"))
                .andExpect(status().isUnauthorized());

        assertThat(login("ogi@anu.com", "ogi123")).contains(".");
    }

    @Test
    @Order(2)
    void protectedEndpointsRequireValidToken() throws Exception {
        mvc.perform(get("/api/sessions/active")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/sessions/active").header("Authorization", "Bearer palsu.token"))
                .andExpect(status().isUnauthorized());
        String userToken = login("ogi@anu.com", "ogi123");
        mvc.perform(get("/api/admin/overview").header("Authorization", bearer(userToken)))
                .andExpect(status().isForbidden());
    }

    @Test
    @Order(3)
    void fullSessionFlow() throws Exception {
        String ogi = login("ogi@anu.com", "ogi123");
        String siti = login("siti@deliverydash.com", "user123");

        // Mulai sesi
        String started = mvc.perform(post("/api/sessions/start").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.resumed").value(false))
                .andReturn().getResponse().getContentAsString();
        int sessionId = JsonPath.read(started, "$.sessionId");

        // Login ulang user yang sama -> melanjutkan; user lain -> 409
        mvc.perform(post("/api/sessions/start").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$.resumed").value(true))
                .andExpect(jsonPath("$.sessionId").value(sessionId));
        mvc.perform(post("/api/sessions/start").header("Authorization", bearer(siti)))
                .andExpect(status().isConflict());

        // Sesi aktif bisa dipulihkan setelah refresh
        mvc.perform(get("/api/sessions/active").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.session.sessionId").value(sessionId));

        // Simulasi data MQTT dari sepeda
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":120,\"rpm\":60,\"link\":1}")).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":130,\"rpm\":70,\"link\":1}")).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":999}")).startsWith("invalid");

        mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bpm").value(130))
                .andExpect(jsonPath("$.totalPoints").value(2));

        // User lain tidak boleh mengintip / menghentikan sesi orang lain
        mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(siti)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(siti)))
                .andExpect(status().isForbidden());

        // Stop -> statistik dihitung server
        mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("completed"))
                .andExpect(jsonPath("$.avgBpm").value(125.0))
                .andExpect(jsonPath("$.maxBpm").value(130))
                .andExpect(jsonPath("$.avgRpm").value(65.0));

        // Tidak bisa diakhiri dua kali, termasuk oleh Unity
        mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(ogi)))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":10,\"durationSec\":60,\"caloriesKcal\":5,\"totalScore\":10}"))
                .andExpect(status().isConflict());

        // Riwayat diambil dari database
        mvc.perform(get("/api/sessions/history").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].sessionId").value(sessionId));
        mvc.perform(get("/api/sessions/" + sessionId + "/chart").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$.bpmData", hasSize(2)));

        // Setelah sesi selesai, user lain boleh memakai sepeda
        mvc.perform(post("/api/sessions/start").header("Authorization", bearer(siti)))
                .andExpect(status().isOk());
    }

    @Test
    @Order(4)
    void unityEndUsesGameSummaryAndFillsMissingStats() throws Exception {
        String siti = login("siti@deliverydash.com", "user123");
        String active = mvc.perform(get("/api/sessions/active").header("Authorization", bearer(siti)))
                .andReturn().getResponse().getContentAsString();
        int sessionId = JsonPath.read(active, "$.session.sessionId");

        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"distanceM":1500,"durationSec":600,"caloriesKcal":0,"totalScore":250,
                                 "deliveries":[{"packageCode":"PKG-1","status":"delivered","score":250}]}
                                """))
                .andExpect(status().isOk());

        mvc.perform(get("/api/sessions/history").header("Authorization", bearer(siti)))
                .andExpect(jsonPath("$[0].totalScore").value(250))
                .andExpect(jsonPath("$[0].distanceM").value(1500.0))
                .andExpect(jsonPath("$[0].caloriesKcal").value(greaterThan(0.0)));
    }

    @Test
    @Order(5)
    void profileIsStoredOnServer() throws Exception {
        String ogi = login("ogi@anu.com", "ogi123");
        mvc.perform(put("/api/users/me").header("Authorization", bearer(ogi)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"Mas Ogi Baru\",\"birthDate\":\"2004-05-15\",\"gender\":\"L\",\"weightKg\":70,\"heightCm\":172}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Mas Ogi Baru"));

        mvc.perform(put("/api/users/me").header("Authorization", bearer(ogi)).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"\",\"weightKg\":5,\"heightCm\":172}"))
                .andExpect(status().isBadRequest());

        mvc.perform(get("/api/users/me").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$.weightKg").value(70.0));
    }

    @Test
    @Order(6)
    void adminDashboardEndpoints() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");

        mvc.perform(get("/api/admin/overview").header("Authorization", bearer(admin)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalUsers").value(2))
                .andExpect(jsonPath("$.completedSessions").value(2));

        mvc.perform(get("/api/admin/sessions").header("Authorization", bearer(admin)))
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].userName").value("Siti Aminah"));

        mvc.perform(get("/api/admin/system-logs").header("Authorization", bearer(admin)))
                .andExpect(status().isOk());

        // Nonaktifkan user -> tidak bisa login; aktifkan kembali
        int sitiId = userRepository.findByEmail("siti@deliverydash.com").orElseThrow().getUserId().intValue();
        mvc.perform(put("/api/admin/users/" + sitiId + "/active").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"isActive\":false}"))
                .andExpect(jsonPath("$.isActive").value(false));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\":\"siti@deliverydash.com\",\"password\":\"user123\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(put("/api/admin/users/" + sitiId + "/active").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"isActive\":true}"))
                .andExpect(jsonPath("$.isActive").value(true));
    }

    @Test
    @Order(7)
    void adminCanCreateUpdateAndDeleteUsers() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");

        String created = mvc.perform(post("/api/admin/users").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Rider Baru","email":"rider.baru@example.com","password":"rahasia123",
                                 "rfidUid":"RFID-TEST-01","birthDate":"2000-01-01","gender":"L",
                                 "weightKg":60,"heightCm":170,"isActive":true}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.name").value("Rider Baru"))
                .andExpect(jsonPath("$.rfidUid").value("RFID-TEST-01"))
                .andExpect(jsonPath("$.hasRfid").value(true))
                .andExpect(jsonPath("$.maxHr").isNumber())
                .andReturn().getResponse().getContentAsString();
        int userId = JsonPath.read(created, "$.id");

        // Email & RFID tidak boleh dobel
        mvc.perform(post("/api/admin/users").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Duplikat","email":"rider.baru@example.com","password":"rahasia123",
                                 "weightKg":60,"heightCm":170}
                                """))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/admin/users").header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Duplikat RFID","email":"lain@example.com","password":"rahasia123",
                                 "rfidUid":"RFID-TEST-01","weightKg":60,"heightCm":170}
                                """))
                .andExpect(status().isConflict());

        // Edit data + ganti password (password lama tidak dikirim)
        mvc.perform(put("/api/admin/users/" + userId).header("Authorization", bearer(admin))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"name":"Rider Diubah","email":"rider.baru@example.com","password":"baru12345",
                                 "rfidUid":"RFID-TEST-02","birthDate":"1999-05-05","gender":"P",
                                 "weightKg":55,"heightCm":165,"isActive":true}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Rider Diubah"))
                .andExpect(jsonPath("$.weightKg").value(55.0))
                .andExpect(jsonPath("$.isActive").value(true));

        // Password baru berlaku untuk login
        assertThat(login("rider.baru@example.com", "baru12345")).contains(".");

        // User yang sudah punya riwayat sesi tidak boleh dihapus
        int ogiId = userRepository.findByEmail("ogi@anu.com").orElseThrow().getUserId().intValue();
        mvc.perform(delete("/api/admin/users/" + ogiId).header("Authorization", bearer(admin)))
                .andExpect(status().isConflict());

        // User tanpa riwayat sesi bisa dihapus
        mvc.perform(delete("/api/admin/users/" + userId).header("Authorization", bearer(admin)))
                .andExpect(status().isNoContent());
        assertThat(userRepository.findByEmail("rider.baru@example.com")).isEmpty();
    }
}
