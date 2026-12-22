package com.nganu.delivery_dash;

import com.jayway.jsonpath.JsonPath;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.DeliveryHistoryRepository;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.PasswordService;
import com.nganu.delivery_dash.service.RfidScanService;
import com.nganu.delivery_dash.service.SessionService;
import com.nganu.delivery_dash.service.TelemetryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "game.reader-key=test-reader")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
class GameApiIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired UserRepository userRepository;
    @Autowired SessionRepository sessionRepository;
    @Autowired DeliveryHistoryRepository deliveryHistoryRepository;
    @Autowired PasswordService passwordService;
    @Autowired TelemetryService telemetryService;
    @Autowired RfidScanService rfidScanService;

    @Test
    void separateSensorsExpireIndependentlyAndMotionKeepsSessionActive() throws Exception {
        String body = mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"rfidUid\":\"982C69E7\"}"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        long id = ((Number) JsonPath.read(body, "$.sessionId")).longValue();
        String path = "/api/game/session/" + id;
        Session ride = sessionRepository.findById(id).orElseThrow();
        var now = LocalDateTime.now();
        ride.setStartTime(now.minusMinutes(1));
        sessionRepository.save(ride);
        assertThat(telemetryService.handlePayload("rpm=1392", now.minusSeconds(20))).isEqualTo("saved");
        ride.setStartTime(now.minusMinutes(40));
        sessionRepository.save(ride);
        assertThat(telemetryService.handlePayload("weight=65000", now.minusSeconds(3))).isEqualTo("saved");
        mvc.perform(get(path + "/latest")).andExpect(status().isOk())
                .andExpect(jsonPath("$.rpm").doesNotExist())
                .andExpect(jsonPath("$.speedKmh").doesNotExist())
                .andExpect(jsonPath("$.weightKg").value(65.0))
                .andExpect(jsonPath("$.distanceM").value(0.0));
        assertThat(telemetryService.handlePayload("rpm=1392", now.minusSeconds(2))).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("bpm=80", now.minusSeconds(1))).isEqualTo("saved");
        assertThat(telemetryService.handlePayload("rpm=0", now)).isEqualTo("saved");
        for (int poll = 0; poll < 2; poll++) {
            mvc.perform(get(path + "/latest")).andExpect(status().isOk())
                    .andExpect(jsonPath("$.bpm").value(80))
                    .andExpect(jsonPath("$.weightKg").value(65.0))
                    .andExpect(jsonPath("$.rpm").value(0.0))
                    .andExpect(jsonPath("$.distanceM").value(4.172));
        }
        mvc.perform(post(path + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":0,\"durationSec\":600,\"caloriesKcal\":0,\"totalScore\":0}"))
                .andExpect(status().isOk());
        assertThat(sessionRepository.findById(id).orElseThrow().getDistanceM()).isEqualTo(4.172);
    }

    @Test
    void gameAuthActiveTelemetryChartAndEndFlow() throws Exception {
        // Awalnya belum ada sesi aktif
        mvc.perform(get("/api/game/session/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false))
                .andExpect(jsonPath("$.sessionId").value(nullValue()));

        mvc.perform(post("/api/game/auth").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"982C69E7\"}"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "wrong").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"982C69E7\"}"))
                .andExpect(status().isUnauthorized());

        // Validasi RFID: kosong / terlalu panjang -> 400, tidak terdaftar -> 404
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"   \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"123456789012345678901\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"FFFFFFFF\"}"))
                .andExpect(status().isNotFound());

        // User nonaktif -> 403
        userRepository.save(User.builder()
                .name("Rider Nonaktif")
                .email("off@deliverydash.com")
                .password(passwordService.hash("pass123"))
                .rfidUid("AABBCCDD")
                .isActive(false)
                .build());
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"aabbccdd\"}"))
                .andExpect(status().isForbidden());

        // User kedua aktif untuk uji bentrok 409
        userRepository.save(User.builder()
                .name("Rider Kedua")
                .email("kedua@deliverydash.com")
                .password(passwordService.hash("pass123"))
                .rfidUid("11223344")
                .weightKg(58.0)
                .maxHr(195)
                .isActive(true)
                .build());

        // Auth pakai UID lowercase + spasi -> normalisasi cocok dengan "982C69E7" milik Mas Ogi
        String authBody = mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\" 982c69e7 \"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Mas Ogi"))
                .andExpect(jsonPath("$.resumed").value(false))
                .andExpect(jsonPath("$.weightKg").value(65.0))
                .andExpect(jsonPath("$.maxHr").value(198))
                .andReturn().getResponse().getContentAsString();
        long sessionId = ((Number) JsonPath.read(authBody, "$.sessionId")).longValue();

        // Cek sesi aktif dari endpoint Unity
        mvc.perform(get("/api/game/session/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(true))
                .andExpect(jsonPath("$.sessionId").value(sessionId))
                .andExpect(jsonPath("$.name").value("Mas Ogi"));

        // Tap ulang user yang sama -> resume sesi yang sama
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"982C69E7\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").value(sessionId))
                .andExpect(jsonPath("$.resumed").value(true));

        // User lain tap saat sepeda sedang dipakai -> 409 Conflict
        mvc.perform(post("/api/game/auth").header("X-Reader-Key", "test-reader").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rfidUid\":\"11223344\"}"))
                .andExpect(status().isConflict());

        // Telemetry MQTT masuk saat sesi aktif -> tersimpan & terbaca di /latest
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":120,\"rpm\":60,\"weightKg\":65,\"link\":1}"))
                .isEqualTo("saved");
        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":130,\"rpm\":70,\"weightKg\":65,\"link\":1}"))
                .isEqualTo("saved");

        mvc.perform(get("/api/game/session/" + sessionId + "/latest"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sessionId").value(sessionId))
                .andExpect(jsonPath("$.status").value("active"))
                .andExpect(jsonPath("$.bpm").value(130))
                .andExpect(jsonPath("$.rpm").value(70.0))
                .andExpect(jsonPath("$.totalPoints").value(2));

        // Validasi delivery DTO panjang > batas ditolak 400
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "distanceM": 1200,
                                  "durationSec": 300,
                                  "caloriesKcal": 0,
                                  "totalScore": 100,
                                  "deliveries": [
                                    {"packageCode": "PKG-123456789012345678901234567890", "status": "delivered", "score": 100}
                                  ]
                                }
                                """))
                .andExpect(status().isBadRequest());

        // Akhiri sesi dari Unity: kirim 0 untuk avg/max sensor & calories -> backend melengkapi dari SensorLog
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "distanceM": 1250.5,
                                  "durationSec": 300,
                                  "avgRpm": 0,
                                  "maxRpm": 0,
                                  "avgBpm": 0,
                                  "maxBpm": 0,
                                  "caloriesKcal": 0,
                                  "totalScore": 350,
                                  "deliveries": [
                                    {"packageCode": " PKG-001 ", "status": " delivered ", "distanceM": 600, "score": 200},
                                    {"packageCode": "PKG-002", "status": "delivered", "distanceM": 650.5, "score": 150}
                                  ]
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.success").value(true));

        Session ended = sessionRepository.findById(sessionId).orElseThrow();
        assertThat(ended.getDistanceM()).isEqualTo(1250.5);
        assertThat(ended.getStatus()).isEqualTo("completed");
        assertThat(ended.getAvgBpm()).isEqualTo(125.0);
        assertThat(ended.getMaxBpm()).isEqualTo(130);
        assertThat(ended.getAvgRpm()).isEqualTo(65.0);
        assertThat(ended.getMaxRpm()).isEqualTo(70.0);
        assertThat(ended.getCaloriesKcal()).isGreaterThan(0.0);
        assertThat(ended.getTotalScore()).isEqualTo(350);
        assertThat(deliveryHistoryRepository.findAll())
                .filteredOn(d -> d.getSession().getSessionId().equals(sessionId))
                .hasSize(2)
                .allSatisfy(d -> {
                    assertThat(d.getPackageCode()).doesNotStartWith(" ").doesNotEndWith(" ");
                    assertThat(d.getStatus()).isEqualTo("delivered");
                });

        // Akhiri dua kali -> 409, dan sesi aktif sekarang kosong
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":10,\"durationSec\":10,\"caloriesKcal\":0,\"totalScore\":0}"))
                .andExpect(status().isConflict());

        mvc.perform(get("/api/game/session/active"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.active").value(false));
    }

    @Test
    void gameClaimsRfidScanAndStartsSession() throws Exception {
        // Isolasi: tutup sesi aktif bila ada sisa dari skenario lain
        sessionRepository.findActiveWithUser().forEach(s -> {
            s.setStatus(SessionService.COMPLETED);
            s.setEndTime(LocalDateTime.now());
            sessionRepository.save(s);
        });

        userRepository.findByEmail("game-claim@test.com").orElseGet(() -> userRepository.save(User.builder()
                .name("Rider Game Claim")
                .email("game-claim@test.com")
                .password(passwordService.hash("pass123"))
                .rfidUid("CAFED00D")
                .weightKg(70.0)
                .maxHr(190)
                .isActive(true)
                .build()));

        long initialAfter = rfidScanService.latestForGame(0)
                .map(RfidScanService.Scan::scanId)
                .orElse(0L);

        // Belum ada scan baru -> 204 No Content
        mvc.perform(get("/api/game/rfid/latest").param("after", String.valueOf(initialAfter)))
                .andExpect(status().isNoContent());

        // Scan RFID masuk dari MQTT -> tersedia di /api/game/rfid/latest tanpa membocorkan UID
        long scanId = rfidScanService.record("cafed00d");
        assertThat(scanId).isPositive();

        String latestBody = mvc.perform(get("/api/game/rfid/latest").param("after", String.valueOf(initialAfter)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.scanId").value(scanId))
                .andReturn().getResponse().getContentAsString();
        assertThat(latestBody).doesNotContain("CAFED00D");

        // Unity claim scan -> sesi permainan dimulai
        String claimBody = mvc.perform(post("/api/game/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + scanId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("Rider Game Claim"))
                .andExpect(jsonPath("$.resumed").value(false))
                .andExpect(jsonPath("$.sessionId").isNumber())
                .andReturn().getResponse().getContentAsString();
        long sessionId = ((Number) JsonPath.read(claimBody, "$.sessionId")).longValue();

        // Claim kedua oleh game ditolak 409 dan tidak muncul lagi di /latest game
        mvc.perform(post("/api/game/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + scanId + "}"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/game/rfid/latest").param("after", String.valueOf(initialAfter)))
                .andExpect(status().isNoContent());

        // Claim web tetap independen pada scanId yang sama -> 200 OK
        mvc.perform(post("/api/auth/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + scanId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value("game-claim@test.com"))
                .andExpect(jsonPath("$.token").isNotEmpty());

        // Kartu belum terdaftar -> claim game mengembalikan 404
        long unknownScanId = rfidScanService.record("0BADCAFE");
        assertThat(unknownScanId).isPositive();
        mvc.perform(post("/api/game/rfid/claim").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"scanId\":" + unknownScanId + "}"))
                .andExpect(status().isNotFound());

        // Bersihkan sesi aktif agar tidak memengaruhi test lain
        mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"distanceM\":100,\"durationSec\":60,\"caloriesKcal\":10,\"totalScore\":50}"))
                .andExpect(status().isOk());
    }
}
