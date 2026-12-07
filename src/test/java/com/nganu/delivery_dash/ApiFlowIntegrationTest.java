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

    /** Buat kode pairing via web lalu tukar menjadi token GAME (meniru Unity). */
    private String pairGame(String userToken) throws Exception {
        String created = mvc.perform(post("/api/game/pairing").header("Authorization", bearer(userToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(created, "$.code");
        String paired = mvc.perform(post("/api/game/pair").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        return JsonPath.read(paired, "$.gameToken");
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

        // Simulasi data MQTT dari sepeda (BPM, RPM, Weight)
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":120,\"rpm\":60,\"weight\":70,\"link\":1}")).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":130,\"rpm\":70,\"weight\":72,\"link\":1}")).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":999}")).startsWith("invalid");

        // Sesi aktif sudah membawa rekap ketiga sensor
        mvc.perform(get("/api/sessions/active").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.session.avgBpm").value(125.0))
                .andExpect(jsonPath("$.session.maxBpm").value(130))
                .andExpect(jsonPath("$.session.avgRpm").value(65.0))
                .andExpect(jsonPath("$.session.maxRpm").value(70.0))
                .andExpect(jsonPath("$.session.avgWeightKg").value(71.0))
                .andExpect(jsonPath("$.session.maxWeightKg").value(72.0));

        mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bpm").value(130))
                .andExpect(jsonPath("$.weightKg").value(72.0))
                .andExpect(jsonPath("$.totalPoints").value(2))
                .andExpect(jsonPath("$.caloriesKcal").isNumber());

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

        // Tidak bisa diakhiri dua kali; endpoint game tanpa token GAME ditolak.
        mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(ogi)))
                .andExpect(status().isConflict());
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":10,\"durationSec\":60,\"caloriesKcal\":5,\"totalScore\":10}"))
                .andExpect(status().isUnauthorized());

        // Riwayat diambil dari database
        mvc.perform(get("/api/sessions/history").header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].sessionId").value(sessionId))
                .andExpect(jsonPath("$[0].avgWeightKg").value(71.0))
                .andExpect(jsonPath("$[0].maxWeightKg").value(72.0));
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

        // Unity menukar kode pairing menjadi token GAME untuk sesi aktif ini.
        String gameToken = pairGame(siti);
        mvc.perform(get("/api/game/session/" + sessionId + "/chart").header("Authorization", bearer(gameToken)))
                .andExpect(status().isOk());

        mvc.perform(post("/api/game/session/" + sessionId + "/end")
                        .header("Authorization", bearer(gameToken))
                        .contentType(MediaType.APPLICATION_JSON)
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
    void gamePairingCodeConnectsUnityAndRejectsReuse() throws Exception {
        String ogi = login("ogi@anu.com", "ogi123");
        String siti = login("siti@deliverydash.com", "user123");

        // 1. Web membuat kode sekali pakai.
        String created = mvc.perform(post("/api/game/pairing").header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.code").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String code = JsonPath.read(created, "$.code");

        // 2. User lain tidak boleh melihat kode milik orang lain.
        mvc.perform(get("/api/game/pairing/" + code).header("Authorization", bearer(siti)))
                .andExpect(status().isNotFound());

        // 3. Status awal menunggu.
        mvc.perform(get("/api/game/pairing/" + code).header("Authorization", bearer(ogi)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("PENDING"));

        // 4. Unity menukar kode -> token GAME + sesi baru.
        String paired = mvc.perform(post("/api/game/pair").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\",\"deviceId\":\"unity-test\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.gameToken").isNotEmpty())
                .andExpect(jsonPath("$.sessionId").isNumber())
                .andReturn().getResponse().getContentAsString();
        String gameToken = JsonPath.read(paired, "$.gameToken");
        int sessionId = JsonPath.read(paired, "$.sessionId");

        // 5. Kode hanya bisa dipakai sekali.
        mvc.perform(post("/api/game/pair").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"code\":\"" + code + "\"}"))
                .andExpect(status().isConflict());

        // 6. Status berubah menjadi terhubung.
        mvc.perform(get("/api/game/pairing/" + code).header("Authorization", bearer(ogi)))
                .andExpect(jsonPath("$.status").value("CLAIMED"))
                .andExpect(jsonPath("$.sessionId").value(sessionId));

        // 7. Token dashboard & token game tidak saling berlaku.
        mvc.perform(get("/api/game/session/" + sessionId + "/chart").header("Authorization", bearer(ogi)))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/sessions/active").header("Authorization", bearer(gameToken)))
                .andExpect(status().isUnauthorized());

        // 8. Token GAME bisa membaca grafik dan mengakhiri sesinya sendiri.
        mvc.perform(get("/api/game/session/" + sessionId + "/chart").header("Authorization", bearer(gameToken)))
                .andExpect(status().isOk());
        mvc.perform(post("/api/game/session/" + sessionId + "/end").header("Authorization", bearer(gameToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":1200,\"durationSec\":420,\"caloriesKcal\":0,\"totalScore\":99}"))
                .andExpect(status().isOk());
    }
}
