package com.nganu.delivery_dash;

import com.jayway.jsonpath.JsonPath;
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

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Alur tap RFID di web: listener -> scan -> CONNECTED -> Unity mengambil token sekali pakai.
 * Memakai context terpisah agar tidak mengganggu hitungan sesi di ApiFlowIntegrationTest.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class GameRfidFlowIntegrationTest {

    private static final String TEST_UID = "RFID-GAMETEST1";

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

    /** Hentikan sesi aktif yang mungkin tertinggal dari test lain. */
    private void stopActiveSessions(String adminToken) throws Exception {
        String overview = mvc.perform(get("/api/admin/overview").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        if (JsonPath.read(overview, "$.activeSession") == null) {
            return;
        }
        Integer activeId = JsonPath.read(overview, "$.activeSession.sessionId");
        mvc.perform(post("/api/admin/sessions/" + activeId + "/stop")
                        .header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk());
    }

    private String createListen(String userToken) throws Exception {
        return mvc.perform(post("/api/game/rfid/listen").header("Authorization", bearer(userToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.listenId").isNotEmpty())
                .andExpect(jsonPath("$.ttlSeconds").isNumber())
                .andReturn().getResponse().getContentAsString();
    }

    private void assignRfid(String adminToken, Long sitiId, String uid) throws Exception {
        mvc.perform(put("/api/admin/users/" + sitiId + "/rfid")
                        .header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"" + uid + "\"}"))
                .andExpect(status().isOk());
    }

    @Test
    void webTapRfidConnectsGameAndDeviceClaimsTokenOnce() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");
        String siti = login("siti@deliverydash.com", "user123");
        Long sitiId = userId("siti@deliverydash.com");

        stopActiveSessions(admin);
        assignRfid(admin, sitiId, TEST_UID);

        try {
            // 1. Web membuat listener.
            String listenBody = createListen(siti);
            String listenId = JsonPath.read(listenBody, "$.listenId");

            // 2. Sebelum tap masih PENDING.
            mvc.perform(get("/api/game/rfid/listen/" + listenId).header("Authorization", bearer(siti)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("PENDING"));

            // 3. Kartu ditempel.
            long scanId = rfidScanService.record(TEST_UID);
            assertThat(scanId).isPositive();

            // 4. Web melihat sesi terhubung.
            String connectedBody = mvc.perform(
                            get("/api/game/rfid/listen/" + listenId).header("Authorization", bearer(siti)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("CONNECTED"))
                    .andExpect(jsonPath("$.sessionId").isNumber())
                    .andReturn().getResponse().getContentAsString();
            int sessionId = JsonPath.read(connectedBody, "$.sessionId");

            // 5. Scan sudah dikonsumsi: login RFID biasa tidak bisa memakainya lagi.
            mvc.perform(post("/api/auth/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                            .content("{\"scanId\":" + scanId + "}"))
                    .andExpect(status().isConflict());

            // 6. Unity mengambil token sekali pakai.
            String paired = mvc.perform(get("/api/game/rfid/device-pending"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.gameToken").isNotEmpty())
                    .andExpect(jsonPath("$.sessionId").value(sessionId))
                    .andExpect(jsonPath("$.userId").value(sitiId.intValue()))
                    .andReturn().getResponse().getContentAsString();
            String gameToken = JsonPath.read(paired, "$.gameToken");

            // 7. Pengambilan kedua kosong (token hanya sekali).
            mvc.perform(get("/api/game/rfid/device-pending")).andExpect(status().isNoContent());

            // 8. Token game berlaku untuk sesi tersebut.
            mvc.perform(get("/api/game/session/" + sessionId + "/chart")
                            .header("Authorization", bearer(gameToken)))
                    .andExpect(status().isOk());

            // Bersihkan: akhiri sesi lewat token game.
            mvc.perform(post("/api/game/session/" + sessionId + "/end")
                            .header("Authorization", bearer(gameToken))
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("{\"distanceM\":0,\"durationSec\":1,\"caloriesKcal\":0,\"totalScore\":0}"))
                    .andExpect(status().isOk());
        } finally {
            mvc.perform(delete("/api/admin/users/" + sitiId + "/rfid")
                            .header("Authorization", bearer(admin)))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void wrongCardAndNonOwnerAreRejected() throws Exception {
        String admin = login("admin@deliverydash.com", "admin123");
        String siti = login("siti@deliverydash.com", "user123");
        String ogi = login("ogi@anu.com", "ogi123");
        Long sitiId = userId("siti@deliverydash.com");

        stopActiveSessions(admin);
        assignRfid(admin, sitiId, TEST_UID);

        try {
            String listenBody = createListen(siti);
            String listenId = JsonPath.read(listenBody, "$.listenId");

            // User lain tidak boleh memakai listener milik Siti.
            mvc.perform(get("/api/game/rfid/listen/" + listenId).header("Authorization", bearer(ogi)))
                    .andExpect(status().isForbidden());

            // Kartu milik admin (bukan Siti) -> WRONG_CARD, tidak memulai sesi.
            rfidScanService.record("RFID-ADMIN-01");
            mvc.perform(get("/api/game/rfid/listen/" + listenId).header("Authorization", bearer(siti)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("WRONG_CARD"));

            // Setelah pesan salah kartu, listener kembali menunggu tap berikutnya.
            mvc.perform(get("/api/game/rfid/listen/" + listenId).header("Authorization", bearer(siti)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.status").value("PENDING"));
        } finally {
            mvc.perform(delete("/api/admin/users/" + sitiId + "/rfid")
                            .header("Authorization", bearer(admin)))
                    .andExpect(status().isOk());
        }
    }

    @Test
    void listenerRequiresUserTokenAndUnknownListenerIsNotFound() throws Exception {
        mvc.perform(post("/api/game/rfid/listen")).andExpect(status().isUnauthorized());

        String admin = login("admin@deliverydash.com", "admin123");
        mvc.perform(post("/api/game/rfid/listen").header("Authorization", bearer(admin)))
                .andExpect(status().isForbidden());

        String siti = login("siti@deliverydash.com", "user123");
        mvc.perform(get("/api/game/rfid/listen/TIDAK-ADA").header("Authorization", bearer(siti)))
                .andExpect(status().isNotFound());
    }

    @Test
    void devicePendingWithoutConfiguredSecretIsOpen() throws Exception {
        // application-test.properties tidak mengisi game.device.secret, jadi tanpa header tetap 2xx
        // (204 bila belum ada token, 200 bila ada sisa test lain).
        mvc.perform(get("/api/game/rfid/device-pending")).andExpect(status().is2xxSuccessful());
    }
}
