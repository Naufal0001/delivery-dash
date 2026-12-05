package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.service.IotDataExchangeService;
import com.nganu.delivery_dash.service.IotMonitoringService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.Map;

@RestController
@RequestMapping("/api/iot")
@RequiredArgsConstructor
public class IotMonitoringController {

    private final IotMonitoringService monitoringService;
    private final IotDataExchangeService dataExchangeService;

    @GetMapping("/overview")
    public Map<String, Object> overview(AuthPrincipal me,
                                        @RequestParam(required = false) Long userId) {
        return monitoringService.getOverview(me, userId);
    }

    @GetMapping("/sensors/{type}")
    public Map<String, Object> sensorDetail(@PathVariable String type,
                                            @RequestParam(defaultValue = "7") int days,
                                            @RequestParam(defaultValue = "ALL") String source,
                                            @RequestParam(required = false) Long userId,
                                            @RequestParam(defaultValue = "100") int recordLimit,
                                            @RequestParam(defaultValue = "0") int recordOffset,
                                            AuthPrincipal me) {
        return monitoringService.getSensorDetail(type, days, source, userId, recordLimit, recordOffset, me);
    }

    @GetMapping("/report")
    public Map<String, Object> report(@RequestParam(defaultValue = "all") String sensor,
                                      @RequestParam(defaultValue = "7") int days,
                                      @RequestParam(defaultValue = "ALL") String source,
                                      @RequestParam(required = false) Long userId,
                                      AuthPrincipal me) {
        return monitoringService.getReportSummary(sensor, days, source, userId, me);
    }

    @GetMapping("/data/export")
    public ResponseEntity<byte[]> exportData(@RequestParam(defaultValue = "all") String sensor,
                                             @RequestParam(defaultValue = "7") int days,
                                             @RequestParam(defaultValue = "ALL") String source,
                                             @RequestParam(required = false) Long userId,
                                             @RequestParam(defaultValue = "xlsx") String format,
                                             AuthPrincipal me) {
        byte[] bytes = dataExchangeService.exportData(sensor, days, source, userId, format, me);
        boolean isCsv = "csv".equalsIgnoreCase(format);
        String ext = isCsv ? "csv" : "xlsx";
        String filename = "deliverydash-iot-" + sensor.toLowerCase() + "-" + days + "d-" + LocalDate.now() + "." + ext;

        HttpHeaders headers = new HttpHeaders();
        headers.setContentDisposition(ContentDisposition.attachment().filename(filename, StandardCharsets.UTF_8).build());
        headers.setContentType(isCsv
                ? new MediaType("text", "csv", StandardCharsets.UTF_8)
                : MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
        return ResponseEntity.ok().headers(headers).body(bytes);
    }

    /** Khusus ADMIN (dijaga AuthInterceptor). */
    @GetMapping("/data/template")
    public ResponseEntity<byte[]> downloadTemplate() {
        byte[] bytes = dataExchangeService.generateTemplateExcel();
        HttpHeaders headers = new HttpHeaders();
        headers.setContentDisposition(ContentDisposition.attachment()
                .filename("template-import-sensor-deliverydash.xlsx", StandardCharsets.UTF_8).build());
        headers.setContentType(MediaType.parseMediaType(
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
        return ResponseEntity.ok().headers(headers).body(bytes);
    }

    /** Khusus ADMIN (dijaga AuthInterceptor). */
    @PostMapping(value = "/data/import", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> importExcel(@RequestPart("file") MultipartFile file, AuthPrincipal admin) {
        return dataExchangeService.importExcel(file, admin);
    }
}
