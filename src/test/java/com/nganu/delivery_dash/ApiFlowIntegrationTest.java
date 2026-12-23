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
 * Data awal dari DatabaseSeeder (ogi@anu.com/ogi123, jody@anu.com/jody123, naubi@anu.com/naubi123, admin).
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
@Order(2)
@org.springframework.transaction.annotation.Transactional
void manualLoginWithoutCardCanViewProfileButCannotPlay() throws Exception {
    var user = userRepository.findByEmail("ogi@anu.com").orElseThrow();
    user.setRfidUid(null);
    userRepository.saveAndFlush(user);
    String auth = bearer(login("ogi@anu.com", "ogi123"));
    mvc.perform(get("/api/users/me").header("Authorization", auth))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.rfidUid").doesNotExist());
    mvc.perform(post("/api/sessions/start").header("Authorization", auth))
            .andExpect(status().isForbidden());
    mvc.perform(post("/api/game/auth").header("Authorization", auth)
                    .contentType(MediaType.APPLICATION_JSON).content("{\"rfidUid\":\"D3422F52\"}"))
            .andExpect(status().isForbidden());
}

@Test
@Order(3)
void fullSessionFlow() throws Exception {
String ogi = login("ogi@anu.com", "ogi123");
String naubi = login("naubi@anu.com", "naubi123");

// Mulai sesi
mvc.perform(get("/api/sessions/preview")).andExpect(status().isUnauthorized());
mvc.perform(get("/api/sessions/preview").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.status").value("waiting"));
mvc.perform(get("/api/sessions/monitor")).andExpect(status().isUnauthorized());
var beforeStart = java.time.LocalDateTime.now();
assertThat(telemetryService.handlePayload("rpm=2320")).isEqualTo("no active session");
mvc.perform(get("/api/sessions/preview").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.status").value("waiting"))
        .andExpect(jsonPath("$.rpm").value(2320.0));
Thread.sleep(1050);
var scaleStart = java.time.LocalDateTime.now().minusNanos(1_000_000_000L);
for (int i = 0; i < 18; i++) {
    telemetryService.observeScale(java.util.Map.of("weight", 73500), scaleStart.plusNanos(i * 50_000_000L));
}
telemetryService.handlePayload("weight=73500");
telemetryService.handlePayload("weight=73400");
telemetryService.handlePayload("bpm=95,weight=73700");
mvc.perform(get("/api/sessions/preview").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.status").value("ready"))
        .andExpect(jsonPath("$.bpm").value(95))
        .andExpect(jsonPath("$.weightKg").value(73.7))
        .andExpect(jsonPath("$.speedKmh").value(greaterThan(12.0)));
mvc.perform(get("/api/sessions/preview").header("Authorization", bearer(naubi)))
        .andExpect(jsonPath("$.status").value("busy"))
        .andExpect(jsonPath("$.bpm").doesNotExist());

String profile = mvc.perform(get("/api/users/me").header("Authorization", bearer(ogi)))
        .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
String payload = "{\"rfidUid\":\"" + JsonPath.read(profile, "$.rfidUid") + "\"}";
mvc.perform(post("/api/game/auth").header("X-Reader-Key", "unconfigured")
                .contentType(MediaType.APPLICATION_JSON).content(payload))
        .andExpect(status().isUnauthorized());
mvc.perform(post("/api/game/auth").header("Authorization", "Bearer invalid")
                .contentType(MediaType.APPLICATION_JSON).content(payload))
        .andExpect(status().isUnauthorized());
mvc.perform(post("/api/game/auth").header("Authorization", bearer(naubi))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
        .andExpect(status().isForbidden());
String started = mvc.perform(post("/api/game/auth").header("Authorization", bearer(ogi))
                .contentType(MediaType.APPLICATION_JSON).content(payload))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.startTime").isNotEmpty())
        .andExpect(jsonPath("$.weightKg").value(73.5))
        .andExpect(jsonPath("$.resumed").value(false))
        .andReturn().getResponse().getContentAsString();
int sessionId = JsonPath.read(started, "$.sessionId");
assertThat(telemetryService.handlePayload("bpm=95,rpm=2320", beforeStart)).isEqualTo("before session");
mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.totalPoints").value(0))
        .andExpect(jsonPath("$.distanceM").value(0.0));
mvc.perform(get("/api/sessions/preview").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.status").value("busy"))
        .andExpect(jsonPath("$.bpm").doesNotExist());

// Login ulang user yang sama -> melanjutkan; user lain -> 409
mvc.perform(post("/api/sessions/start").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.resumed").value(true))
        .andExpect(jsonPath("$.sessionId").value(sessionId));
mvc.perform(post("/api/sessions/start").header("Authorization", bearer(naubi)))
        .andExpect(status().isConflict());

// Sesi aktif bisa dipulihkan setelah refresh
mvc.perform(get("/api/sessions/active").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.active").value(true))
        .andExpect(jsonPath("$.session.sessionId").value(sessionId));

mvc.perform(get("/api/sessions/calorie-estimate?targetKcal=300&bpm=140").header("Authorization", bearer(ogi)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.method").value("KEYTEL"))
        .andExpect(jsonPath("$.durationSec").value(greaterThan(0)));
mvc.perform(get("/api/sessions/calorie-estimate?targetKcal=300&bpm=89").header("Authorization", bearer(ogi)))
        .andExpect(status().isBadRequest());

// Simulasi data MQTT dari sepeda (BPM, RPM, Weight)
assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":120,\"rpm\":60,\"weight\":70000,\"link\":1}")).isEqualTo("saved");
assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":130,\"rpm\":70,\"weight\":72000,\"link\":1}")).isEqualTo("saved");
assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":999}")).startsWith("invalid");

mvc.perform(get("/api/sessions/monitor").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.rpmThreshold").value(2552.0))
        .andExpect(jsonPath("$.snapshot.sessionId").value(sessionId))
        .andExpect(jsonPath("$.snapshot.bpm").value(130))
        .andExpect(jsonPath("$.snapshot.rpm").value(70.0))
        .andExpect(jsonPath("$.snapshot.weightKg").value(72.0))
        .andExpect(jsonPath("$.snapshot.bpmAt").isNotEmpty());
mvc.perform(get("/api/sessions/monitor").header("Authorization", bearer(naubi)))
        .andExpect(jsonPath("$.snapshot.status").value("busy"))
        .andExpect(jsonPath("$.snapshot.bpm").doesNotExist());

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
        .andExpect(jsonPath("$.calorieWeightKg").value(73.5))
        .andExpect(jsonPath("$.totalPoints").value(2))
        .andExpect(jsonPath("$.calorieMethod").value("PAUSED"))
        .andExpect(jsonPath("$.caloriesPerMinute").value(0.0))
        .andExpect(jsonPath("$.caloriesKcal").doesNotExist());

// User lain tidak boleh mengintip / menghentikan sesi orang lain
mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(naubi)))
        .andExpect(status().isForbidden());
mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(naubi)))
        .andExpect(status().isForbidden());

// Stop -> statistik dihitung server
mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(ogi)))
        .andExpect(status().isOk())
        .andExpect(jsonPath("$.status").value("completed"))
        .andExpect(jsonPath("$.weightKg").value(73.5))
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
        .andExpect(jsonPath("$[0].sessionId").value(sessionId))
        .andExpect(jsonPath("$[0].avgWeightKg").value(71.0))
        .andExpect(jsonPath("$[0].maxWeightKg").value(72.0));
mvc.perform(get("/api/sessions/" + sessionId + "/chart").header("Authorization", bearer(ogi)))
        .andExpect(jsonPath("$.bpmData", hasSize(2)))
        .andExpect(jsonPath("$.weightData", hasSize(2)))
        .andExpect(jsonPath("$.weightData[0]").value(70.0))
        .andExpect(jsonPath("$.weightData[1]").value(72.0));

mvc.perform(get("/api/sessions/monitor").header("Authorization", bearer(naubi)))
        .andExpect(jsonPath("$.snapshot.status").value("waiting"))
        .andExpect(jsonPath("$.snapshot.bpm").doesNotExist());

// Setelah sesi selesai, user lain boleh memakai sepeda
mvc.perform(post("/api/sessions/start").header("Authorization", bearer(naubi)))
        .andExpect(status().isOk());
}

@Test
@Order(4)
void unityEndUsesGameSummaryAndFillsMissingStats() throws Exception {
String naubi = login("naubi@anu.com", "naubi123");
String active = mvc.perform(get("/api/sessions/active").header("Authorization", bearer(naubi)))
        .andReturn().getResponse().getContentAsString();
int sessionId = JsonPath.read(active, "$.session.sessionId");

mvc.perform(post("/api/game/session/" + sessionId + "/end").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"distanceM":1500,"durationSec":600,"caloriesKcal":0,"totalScore":250,
                                "deliveries":[{"packageCode":"PKG-1","status":"delivered","score":250}]}
                        """))
        .andExpect(status().isOk());

mvc.perform(get("/api/sessions/history").header("Authorization", bearer(naubi)))
        .andExpect(jsonPath("$[0].totalScore").value(250))
        .andExpect(jsonPath("$[0].distanceM").value(1500.0))
        .andExpect(jsonPath("$[0].caloriesKcal").doesNotExist());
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
        .andExpect(jsonPath("$.totalUsers").value(3))
        .andExpect(jsonPath("$.completedSessions").value(2));

mvc.perform(get("/api/admin/sessions").header("Authorization", bearer(admin)))
        .andExpect(jsonPath("$", hasSize(2)))
        .andExpect(jsonPath("$[0].userName").value("Naubi"));

mvc.perform(get("/api/admin/system-logs").header("Authorization", bearer(admin)))
        .andExpect(status().isOk());

// Nonaktifkan user -> tidak bisa login; aktifkan kembali
int naubiId = userRepository.findByEmail("naubi@anu.com").orElseThrow().getUserId().intValue();
mvc.perform(put("/api/admin/users/" + naubiId + "/active").header("Authorization", bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"isActive\":false}"))
        .andExpect(jsonPath("$.isActive").value(false));
mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"naubi@anu.com\",\"password\":\"naubi123\"}"))
        .andExpect(status().isForbidden());
mvc.perform(put("/api/admin/users/" + naubiId + "/active").header("Authorization", bearer(admin))
                .contentType(MediaType.APPLICATION_JSON).content("{\"isActive\":true}"))
                .andExpect(jsonPath("$.isActive").value(true));
    }
}
