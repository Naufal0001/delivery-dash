
package com.nganu.delivery_dash;

import com.jayway.jsonpath.JsonPath;
import com.nganu.delivery_dash.service.TelemetryService;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.io.ByteArrayOutputStream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasSize;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.BEFORE_CLASS)
class IotControlRoomIntegrationTest {

    @Autowired MockMvc mvc;
    @Autowired TelemetryService telemetryService;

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
    void roleAccessEnforcedForControlAndImport() throws Exception {
        String userToken = login("ogi@anu.com", "ogi123");

        mvc.perform(get("/api/iot/control/status").header("Authorization", bearer(userToken)))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/iot/control/buzzer").header("Authorization", bearer(userToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"command\":\"ON\"}"))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/iot/data/template").header("Authorization", bearer(userToken)))
                .andExpect(status().isForbidden());

        mvc.perform(get("/api/iot/overview").header("Authorization", bearer(userToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sensors", hasSize(3)));
    }

    @Test
    @Order(2)
    void autoBuzzerTriggersOnHighBpmAndWeightTelemetryIsRecorded() throws Exception {
        String adminToken = login("admin@deliverydash.com", "admin123");
        String ogiToken = login("ogi@anu.com", "ogi123");

        mvc.perform(put("/api/iot/control/settings").header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "automationMode":"AUTO",
                                  "bpmThreshold":150,
                                  "useUserMaxHr":false,
                                  "autoOffBelowThreshold":true,
                                  "maxWeightKg":100.0
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bpmThreshold").value(150));

        String started = mvc.perform(post("/api/sessions/start").header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        int sessionId = JsonPath.read(started, "$.sessionId");

        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":168,\"rpm\":2320,\"weight\":67500,\"link\":1}"))
                .isEqualTo("saved");

        mvc.perform(get("/api/sessions/" + sessionId + "/latest").header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.bpm").value(168))
                .andExpect(jsonPath("$.rpm").value(2320.0))
                .andExpect(jsonPath("$.speedKmh").value(org.hamcrest.Matchers.closeTo(12.516, 1e-9)))
                .andExpect(jsonPath("$.distanceM").value(0.0))
                .andExpect(jsonPath("$.weightKg").value(67.5));

        mvc.perform(get("/api/iot/overview").header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sensors[1].speedKmh").value(org.hamcrest.Matchers.closeTo(12.516, 1e-9)))
                .andExpect(jsonPath("$.activeSession.distanceM").value(0.0));

        mvc.perform(get("/api/iot/control/status").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setting.buzzerState").value("ON"))
                .andExpect(jsonPath("$.history[0].command").value("ON"))
                .andExpect(jsonPath("$.history[0].mode").value("AUTO"));

        assertThat(telemetryService.handlePayload("{\"v\":1,\"bpm\":130,\"rpm\":55,\"weight\":67500,\"link\":1}"))
                .isEqualTo("saved");

        mvc.perform(get("/api/iot/control/status").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.setting.buzzerState").value("OFF"))
                .andExpect(jsonPath("$.history[0].command").value("OFF"))
                .andExpect(jsonPath("$.history[0].mode").value("AUTO"));

        mvc.perform(post("/api/iot/control/buzzer").header("Authorization", bearer(adminToken))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"command\":\"ON\",\"reason\":\"Uji manual buzzer\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.mode").value("MANUAL"))
                .andExpect(jsonPath("$.command").value("ON"));

        mvc.perform(post("/api/sessions/" + sessionId + "/stop").header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk());
    }

    @Test
    @Order(5)
    void mqttWeightIsOptionalAndStoredInKilograms() throws Exception {
        String auth = bearer(login("ogi@anu.com", "ogi123"));
        String started = mvc.perform(post("/api/sessions/start").header("Authorization", auth))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        int sessionId = JsonPath.read(started, "$.sessionId");
        String session = "/api/sessions/" + sessionId;

        assertThat(telemetryService.handlePayload("D,bpm=110,rpm=60,weight=2329")).isEqualTo("saved");
        mvc.perform(get(session + "/latest").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weightKg").value(2.329));

        assertThat(telemetryService.handlePayload("D,bpm=110,rpm=60,weightKg=67.5")).isEqualTo("saved");
        mvc.perform(get(session + "/latest").header("Authorization", auth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.weightKg").value(67.5));

        int bpm = 110;
        for (String field : new String[]{"weight=250001", "weight=-1", "weight=0", "weight=error", "weightKg=251", ""}) {
            bpm++;
            assertThat(telemetryService.handlePayload("D,bpm=" + bpm + ",rpm=62.5," + field)).isEqualTo("saved");
            mvc.perform(get(session + "/latest").header("Authorization", auth))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.bpm").value(bpm))
                    .andExpect(jsonPath("$.rpm").value(62.5))
                    .andExpect(jsonPath("$.weightKg").doesNotExist());
        }
        mvc.perform(post(session + "/stop").header("Authorization", auth)).andExpect(status().isOk());
    }

    @Test
    @Order(3)
    void sensorPeriodStatsAndRoleScopedReport() throws Exception {
        String ogiToken = login("ogi@anu.com", "ogi123");
        String naubiToken = login("naubi@anu.com", "naubi123");
        String adminToken = login("admin@deliverydash.com", "admin123");

        mvc.perform(get("/api/iot/sensors/weight?days=30").header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.latestValue").value(67.5))
                .andExpect(jsonPath("$.stats.count").value(2))
                .andExpect(jsonPath("$.coverage.isPartial").value(true))
                .andExpect(jsonPath("$.recordTotal").value(2))
                .andExpect(jsonPath("$.recordLimit").value(100))
                .andExpect(jsonPath("$.recordOffset").value(0));

        mvc.perform(get("/api/iot/sensors/weight?days=30&recordLimit=1&recordOffset=1")
                        .header("Authorization", bearer(ogiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.records", hasSize(1)))
                .andExpect(jsonPath("$.recordTotal").value(2))
                .andExpect(jsonPath("$.recordLimit").value(1))
                .andExpect(jsonPath("$.recordOffset").value(1));

        mvc.perform(get("/api/iot/report?days=7").header("Authorization", bearer(naubiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(0))
                .andExpect(jsonPath("$.isAdminView").value(false));

        mvc.perform(get("/api/iot/report?days=7").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(greaterThanOrEqualTo(2)))
                .andExpect(jsonPath("$.isAdminView").value(true));
    }

    @Test
    @Order(4)
    void templateDownloadValidatedImportWithAntiDuplicateAndExport() throws Exception {
        String adminToken = login("admin@deliverydash.com", "admin123");
        String naubiToken = login("naubi@anu.com", "naubi123");

        byte[] templateBytes = mvc.perform(get("/api/iot/data/template").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(templateBytes.length).isGreaterThan(100);
        assertThat(templateBytes[0]).isEqualTo((byte) 'P');
        assertThat(templateBytes[1]).isEqualTo((byte) 'K');

        byte[] uploadBytes;
        try (XSSFWorkbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = wb.createSheet("Data_Sensor");
            Row h = sheet.createRow(0);
            h.createCell(0).setCellValue("device_id");
            h.createCell(1).setCellValue("sensor_type");
            h.createCell(2).setCellValue("value");
            h.createCell(3).setCellValue("unit");
            h.createCell(4).setCellValue("recorded_at");
            h.createCell(5).setCellValue("user_email");

            String ts1 = java.time.LocalDateTime.now().minusHours(2).withNano(0)
                    .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));
            String ts2 = java.time.LocalDateTime.now().minusHours(1).withNano(0)
                    .format(java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"));

            Row r1 = sheet.createRow(1);
            r1.createCell(0).setCellValue("ESP32-BIKE-01");
            r1.createCell(1).setCellValue("bpm");
            r1.createCell(2).setCellValue(112);
            r1.createCell(3).setCellValue("BPM");
            r1.createCell(4).setCellValue(ts1);
            r1.createCell(5).setCellValue("naubi@anu.com");

            // Duplikat dalam file
            Row r2 = sheet.createRow(2);
            r2.createCell(0).setCellValue("ESP32-BIKE-01");
            r2.createCell(1).setCellValue("bpm");
            r2.createCell(2).setCellValue(112);
            r2.createCell(3).setCellValue("BPM");
            r2.createCell(4).setCellValue(ts1);
            r2.createCell(5).setCellValue("naubi@anu.com");

            // Nilai tidak valid (BPM > 250)
            Row r3 = sheet.createRow(3);
            r3.createCell(0).setCellValue("ESP32-BIKE-01");
            r3.createCell(1).setCellValue("bpm");
            r3.createCell(2).setCellValue(999);
            r3.createCell(3).setCellValue("BPM");
            r3.createCell(4).setCellValue(ts2);
            r3.createCell(5).setCellValue("naubi@anu.com");

            // Weight valid
            Row r4 = sheet.createRow(4);
            r4.createCell(0).setCellValue("ESP32-BIKE-01");
            r4.createCell(1).setCellValue("weight");
            r4.createCell(2).setCellValue(54.5);
            r4.createCell(3).setCellValue("kg");
            r4.createCell(4).setCellValue(ts2);
            r4.createCell(5).setCellValue("naubi@anu.com");

            wb.write(out);
            uploadBytes = out.toByteArray();
        }

        MockMultipartFile file = new MockMultipartFile(
                "file", "import-test.xlsx",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                uploadBytes);

        mvc.perform(multipart("/api/iot/data/import").file(file).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalRows").value(4))
                .andExpect(jsonPath("$.importedCount").value(2))
                .andExpect(jsonPath("$.duplicateCount").value(1))
                .andExpect(jsonPath("$.errorCount").value(1));

        // Import ulang file yang sama -> duplikat dilewati, tidak menggandakan data
        mvc.perform(multipart("/api/iot/data/import").file(file).header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.importedCount").value(0))
                .andExpect(jsonPath("$.duplicateCount").value(3));

        // Naubi melihat data hasil IMPORT miliknya sendiri
        mvc.perform(get("/api/iot/sensors/bpm?days=7&source=IMPORT").header("Authorization", bearer(naubiToken)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.stats.importCount").value(1))
                .andExpect(jsonPath("$.stats.liveCount").value(0))
                .andExpect(jsonPath("$.latestValue").value(112.0));

        // Export CSV & XLSX
        String csv = mvc.perform(get("/api/iot/data/export?format=csv&days=7").header("Authorization", bearer(naubiToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(csv).contains("IMPORT").contains("Naubi").contains("112.0");

        byte[] xlsxExport = mvc.perform(get("/api/iot/data/export?format=xlsx&days=7").header("Authorization", bearer(adminToken)))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(xlsxExport[0]).isEqualTo((byte) 'P');
        assertThat(xlsxExport[1]).isEqualTo((byte) 'K');
    }
}
