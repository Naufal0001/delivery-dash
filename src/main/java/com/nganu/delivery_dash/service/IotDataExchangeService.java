package com.nganu.delivery_dash.service;

import com.nganu.delivery_dash.entity.SensorLog;
import com.nganu.delivery_dash.entity.User;
import com.nganu.delivery_dash.repository.AdminRepository;
import com.nganu.delivery_dash.repository.SensorLogRepository;
import com.nganu.delivery_dash.repository.UserRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.*;

@Slf4j
@Service
@RequiredArgsConstructor
public class IotDataExchangeService {

    private static final DateTimeFormatter TS_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final List<DateTimeFormatter> IMPORT_FORMATS = List.of(
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss"),
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm"),
            DateTimeFormatter.ISO_LOCAL_DATE_TIME,
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm:ss"),
            DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm")
    );

    private final SensorLogRepository sensorLogRepository;
    private final UserRepository userRepository;
    private final AdminRepository adminRepository;
    private final IotMonitoringService monitoringService;
    private final SystemLogService systemLogService;

    public byte[] generateTemplateExcel() {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle headerStyle = createHeaderStyle(wb);

            Sheet dataSheet = wb.createSheet("Data_Sensor");
            String[] headers = {"device_id", "sensor_type", "value", "unit", "recorded_at", "user_email"};
            Row headerRow = dataSheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                Cell cell = headerRow.createCell(i);
                cell.setCellValue(headers[i]);
                cell.setCellStyle(headerStyle);
            }

            LocalDateTime sampleBase = LocalDateTime.now().withSecond(0).withNano(0);
            Object[][] samples = {
                    {"ESP32-BIKE-01", "bpm", 118, "BPM", sampleBase.minusMinutes(30).format(TS_FORMAT), "ogi@anu.com"},
                    {"ESP32-BIKE-01", "rpm", 62.5, "RPM", sampleBase.minusMinutes(30).format(TS_FORMAT), "ogi@anu.com"},
                    {"ESP32-BIKE-01", "weight", 65.2, "kg", sampleBase.minusMinutes(30).format(TS_FORMAT), "ogi@anu.com"},
            };
            for (int r = 0; r < samples.length; r++) {
                Row row = dataSheet.createRow(r + 1);
                for (int c = 0; c < samples[r].length; c++) {
                    Object v = samples[r][c];
                    if (v instanceof Number n) {
                        row.createCell(c).setCellValue(n.doubleValue());
                    } else {
                        row.createCell(c).setCellValue(String.valueOf(v));
                    }
                }
            }
            for (int i = 0; i < headers.length; i++) {
                dataSheet.autoSizeColumn(i);
            }

            Sheet guide = wb.createSheet("Panduan");
            String[][] notes = {
                    {"Kolom", "Ketentuan Pengisian"},
                    {"device_id", "Identitas perangkat sensor (maks 50 karakter), contoh: ESP32-BIKE-01"},
                    {"sensor_type", "Wajib salah satu: bpm, rpm, atau weight"},
                    {"value", "Nilai numerik valid (bpm: 1-250, rpm: 0-23200, weight: 0.5-250)"},
                    {"unit", "Satuan: BPM (untuk bpm), RPM (untuk rpm), kg (untuk weight)"},
                    {"recorded_at", "Format waktu: yyyy-MM-dd HH:mm:ss (contoh: 2026-11-27 10:15:00) atau tanggal Excel"},
                    {"user_email", "Opsional. Email akun terdaftar agar data terhubung ke user tertentu"},
                    {"Catatan", "Data hasil import otomatis ditandai sumber IMPORT dan data duplikat dilewati tanpa menghapus data lama."}
            };
            for (int r = 0; r < notes.length; r++) {
                Row row = guide.createRow(r);
                Cell c0 = row.createCell(0);
                Cell c1 = row.createCell(1);
                c0.setCellValue(notes[r][0]);
                c1.setCellValue(notes[r][1]);
                if (r == 0) {
                    c0.setCellStyle(headerStyle);
                    c1.setCellStyle(headerStyle);
                }
            }
            guide.autoSizeColumn(0);
            guide.autoSizeColumn(1);

            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Gagal membuat template Excel");
        }
    }

    public byte[] exportData(String rawSensor, int rawDays, String rawSource,
                             Long requestedUserId, String format, AuthPrincipal me) {
        String sensor = monitoringService.validateSensorType(
                rawSensor == null || rawSensor.isBlank() ? "all" : rawSensor, true);
        int days = monitoringService.validateDays(rawDays);
        String dbSource = monitoringService.normalizeSourceFilter(rawSource);
        Long effectiveUserId = monitoringService.resolveEffectiveUserId(me, requestedUserId);

        LocalDateTime since = LocalDateTime.now().minusDays(days);
        List<SensorLog> logs = sensorLogRepository.findForPeriod(since, effectiveUserId, dbSource);
        List<ExportRow> rows = flattenForExport(logs, sensor);

        String fmt = format == null ? "xlsx" : format.trim().toLowerCase(Locale.ROOT);
        if ("csv".equals(fmt)) {
            return buildCsv(rows);
        }
        if ("xlsx".equals(fmt)) {
            return buildXlsx(rows);
        }
        throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Format export harus xlsx atau csv");
    }

    @Transactional
    public Map<String, Object> importExcel(MultipartFile file, AuthPrincipal admin) {
        if (file == null || file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File Excel wajib diunggah");
        }
        String filename = file.getOriginalFilename() == null ? "" : file.getOriginalFilename().toLowerCase(Locale.ROOT);
        if (!filename.endsWith(".xlsx")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Format file harus .xlsx (Excel)");
        }

        List<Map<String, Object>> errors = new ArrayList<>();
        List<SensorLog> toSave = new ArrayList<>();
        Set<String> seenInBatch = new HashSet<>();
        int totalRows = 0;
        int duplicateCount = 0;

        try (InputStream in = file.getInputStream(); Workbook wb = new XSSFWorkbook(in)) {
            if (wb.getNumberOfSheets() == 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File Excel tidak memiliki sheet");
            }
            Sheet sheet = wb.getSheetAt(0);
            Row headerRow = sheet.getRow(0);
            if (headerRow == null) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Baris header tidak ditemukan di baris 1");
            }
            Map<String, Integer> colIndex = parseHeaders(headerRow);
            for (String required : List.of("device_id", "sensor_type", "value", "unit", "recorded_at")) {
                if (!colIndex.containsKey(required)) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Kolom wajib '" + required + "' tidak ditemukan. Gunakan template resmi.");
                }
            }

            DataFormatter formatter = new DataFormatter();
            int lastRow = sheet.getLastRowNum();
            for (int r = 1; r <= lastRow; r++) {
                Row row = sheet.getRow(r);
                if (row == null || isRowBlank(row, formatter)) {
                    continue;
                }
                totalRows++;
                int excelRowNumber = r + 1;

                try {
                    String deviceId = readString(row, colIndex.get("device_id"), formatter);
                    if (deviceId.isBlank() || deviceId.length() > 50) {
                        throw new IllegalArgumentException("device_id kosong atau lebih dari 50 karakter");
                    }

                    String sensorType = readString(row, colIndex.get("sensor_type"), formatter).toLowerCase(Locale.ROOT);
                    if (!Set.of("bpm", "rpm", "weight").contains(sensorType)) {
                        throw new IllegalArgumentException("sensor_type harus bpm, rpm, atau weight");
                    }

                    Double numericVal = readNumeric(row, colIndex.get("value"), formatter);
                    validateRange(sensorType, numericVal);

                    String unit = readString(row, colIndex.get("unit"), formatter);
                    validateUnit(sensorType, unit);

                    LocalDateTime recordedAt = readTimestamp(row.getCell(colIndex.get("recorded_at")), formatter);

                    User owner = null;
                    Integer emailCol = colIndex.get("user_email");
                    if (emailCol != null) {
                        String email = readString(row, emailCol, formatter);
                        if (!email.isBlank()) {
                            owner = userRepository.findByEmail(email)
                                    .orElseThrow(() -> new IllegalArgumentException("user_email tidak terdaftar: " + email));
                        }
                    }

                    String dedupKey = deviceId + "|" + sensorType + "|" + recordedAt;
                    if (!seenInBatch.add(dedupKey) || sensorLogRepository.existsDuplicate(deviceId, recordedAt, sensorType)) {
                        duplicateCount++;
                        continue;
                    }

                    SensorLog.SensorLogBuilder builder = SensorLog.builder()
                            .deviceId(deviceId)
                            .user(owner)
                            .dataSource("IMPORT")
                            .recordedAt(recordedAt)
                            .isValid(true);
                    switch (sensorType) {
                        case "bpm" -> builder.bpm((int) Math.round(numericVal));
                        case "rpm" -> builder.rpm(round1(numericVal));
                        case "weight" -> builder.weightKg(round1(numericVal));
                    }
                    toSave.add(builder.build());
                } catch (IllegalArgumentException ex) {
                    Map<String, Object> err = new LinkedHashMap<>();
                    err.put("rowNumber", excelRowNumber);
                    err.put("reason", ex.getMessage());
                    errors.add(err);
                }
            }
        } catch (ResponseStatusException rse) {
            throw rse;
        } catch (Exception e) {
            log.warn("[import] gagal membaca file Excel: {}", e.getMessage());
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "File Excel tidak valid atau rusak");
        }

        if (!toSave.isEmpty()) {
            sensorLogRepository.saveAll(toSave);
        }

        String adminName = adminRepository.findById(admin.id())
                .map(a -> a.getName())
                .orElse("Admin #" + admin.id());

        systemLogService.record(SystemLogService.DATA_IMPORT,
                "Import Excel oleh " + adminName + ": total=" + totalRows
                        + ", masuk=" + toSave.size() + ", duplikat=" + duplicateCount + ", error=" + errors.size());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("totalRows", totalRows);
        result.put("importedCount", toSave.size());
        result.put("duplicateCount", duplicateCount);
        result.put("errorCount", errors.size());
        result.put("errors", errors);
        return result;
    }

    private List<ExportRow> flattenForExport(List<SensorLog> logs, String sensorFilter) {
        List<String> targets = "all".equals(sensorFilter) ? List.of("bpm", "rpm", "weight") : List.of(sensorFilter);
        List<ExportRow> out = new ArrayList<>();
        for (SensorLog l : logs) {
            String owner = l.getUser() != null
                    ? l.getUser().getName()
                    : (l.getSession() != null && l.getSession().getUser() != null ? l.getSession().getUser().getName() : "-");
            for (String s : targets) {
                Double val = IotMonitoringService.extractSensorValue(l, s);
                if (val == null) continue;
                out.add(new ExportRow(
                        l.getLogId(),
                        l.getRecordedAt() != null ? l.getRecordedAt().format(TS_FORMAT) : "",
                        l.getDeviceId(),
                        owner,
                        s,
                        round1(val),
                        IotMonitoringService.unitFor(s),
                        l.getDataSource(),
                        Boolean.TRUE.equals(l.getIsValid()) ? "VALID" : "INVALID"
                ));
            }
        }
        return out;
    }

    private byte[] buildXlsx(List<ExportRow> rows) {
        try (Workbook wb = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            CellStyle headerStyle = createHeaderStyle(wb);
            Sheet sheet = wb.createSheet("Export_Sensor");
            String[] headers = {"log_id", "recorded_at", "device_id", "user_name", "sensor_type", "value", "unit", "data_source", "status"};
            Row hr = sheet.createRow(0);
            for (int i = 0; i < headers.length; i++) {
                Cell c = hr.createCell(i);
                c.setCellValue(headers[i]);
                c.setCellStyle(headerStyle);
            }
            for (int i = 0; i < rows.size(); i++) {
                ExportRow r = rows.get(i);
                Row row = sheet.createRow(i + 1);
                row.createCell(0).setCellValue(r.logId != null ? r.logId : 0);
                row.createCell(1).setCellValue(r.recordedAt);
                row.createCell(2).setCellValue(r.deviceId);
                row.createCell(3).setCellValue(r.userName);
                row.createCell(4).setCellValue(r.sensorType);
                row.createCell(5).setCellValue(r.value);
                row.createCell(6).setCellValue(r.unit);
                row.createCell(7).setCellValue(r.dataSource);
                row.createCell(8).setCellValue(r.status);
            }
            for (int i = 0; i < headers.length; i++) {
                sheet.autoSizeColumn(i);
            }
            wb.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Gagal mengekspor Excel");
        }
    }

    private byte[] buildCsv(List<ExportRow> rows) {
        StringBuilder sb = new StringBuilder();
        sb.append("log_id,recorded_at,device_id,user_name,sensor_type,value,unit,data_source,status\n");
        for (ExportRow r : rows) {
            sb.append(r.logId != null ? r.logId : "").append(',')
                    .append(csvCell(r.recordedAt)).append(',')
                    .append(csvCell(r.deviceId)).append(',')
                    .append(csvCell(r.userName)).append(',')
                    .append(csvCell(r.sensorType)).append(',')
                    .append(r.value).append(',')
                    .append(csvCell(r.unit)).append(',')
                    .append(csvCell(r.dataSource)).append(',')
                    .append(csvCell(r.status)).append('\n');
        }
        return sb.toString().getBytes(StandardCharsets.UTF_8);
    }

    private static String csvCell(String v) {
        if (v == null) return "";
        String safe = v;
        if (!safe.isEmpty() && (safe.startsWith("=") || safe.startsWith("+") || safe.startsWith("-") || safe.startsWith("@"))) {
            safe = "'" + safe;
        }
        if (safe.contains(",") || safe.contains("\"") || safe.contains("\n")) {
            return "\"" + safe.replace("\"", "\"\"") + "\"";
        }
        return safe;
    }

    private static CellStyle createHeaderStyle(Workbook wb) {
        CellStyle style = wb.createCellStyle();
        Font font = wb.createFont();
        font.setBold(true);
        style.setFont(font);
        style.setFillForegroundColor(IndexedColors.GREY_25_PERCENT.getIndex());
        style.setFillPattern(FillPatternType.SOLID_FOREGROUND);
        return style;
    }

    private static Map<String, Integer> parseHeaders(Row headerRow) {
        Map<String, Integer> map = new HashMap<>();
        DataFormatter formatter = new DataFormatter();
        for (int c = 0; c < headerRow.getLastCellNum(); c++) {
            Cell cell = headerRow.getCell(c);
            if (cell == null) continue;
            String name = formatter.formatCellValue(cell).trim().toLowerCase(Locale.ROOT);
            if (!name.isBlank()) {
                map.put(name, c);
            }
        }
        return map;
    }

    private static boolean isRowBlank(Row row, DataFormatter formatter) {
        for (int c = 0; c < row.getLastCellNum(); c++) {
            Cell cell = row.getCell(c);
            if (cell != null && !formatter.formatCellValue(cell).trim().isEmpty()) {
                return false;
            }
        }
        return true;
    }

    private static String readString(Row row, Integer idx, DataFormatter formatter) {
        if (idx == null) return "";
        Cell cell = row.getCell(idx);
        return cell == null ? "" : formatter.formatCellValue(cell).trim();
    }

    private static Double readNumeric(Row row, Integer idx, DataFormatter formatter) {
        if (idx == null) throw new IllegalArgumentException("Nilai sensor kosong");
        Cell cell = row.getCell(idx);
        if (cell == null) throw new IllegalArgumentException("Nilai sensor kosong");
        if (cell.getCellType() == CellType.NUMERIC) {
            return cell.getNumericCellValue();
        }
        String text = formatter.formatCellValue(cell).trim().replace(",", ".");
        if (text.isEmpty()) throw new IllegalArgumentException("Nilai sensor kosong");
        try {
            double val = Double.parseDouble(text);
            if (!Double.isFinite(val)) throw new IllegalArgumentException("Nilai tidak valid");
            return val;
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("Nilai sensor bukan angka valid: '" + text + "'");
        }
    }

    private static LocalDateTime readTimestamp(Cell cell, DataFormatter formatter) {
        if (cell == null) {
            throw new IllegalArgumentException("recorded_at kosong");
        }
        if (cell.getCellType() == CellType.NUMERIC && DateUtil.isCellDateFormatted(cell)) {
            Date date = cell.getDateCellValue();
            return LocalDateTime.ofInstant(date.toInstant(), ZoneId.systemDefault()).withNano(0);
        }
        String text = formatter.formatCellValue(cell).trim();
        if (text.isEmpty()) {
            throw new IllegalArgumentException("recorded_at kosong");
        }
        for (DateTimeFormatter fmt : IMPORT_FORMATS) {
            try {
                return LocalDateTime.parse(text, fmt).withNano(0);
            } catch (DateTimeParseException ignored) {
            }
        }
        throw new IllegalArgumentException("Format recorded_at tidak valid ('" + text + "'), gunakan yyyy-MM-dd HH:mm:ss");
    }

    private static void validateRange(String sensorType, double value) {
        switch (sensorType) {
            case "bpm" -> {
                if (value < 1 || value > 250) throw new IllegalArgumentException("Nilai BPM harus antara 1 - 250");
            }
            case "rpm" -> {
                if (value < 0 || value > RollerMotion.MAX_ROLLER_RPM) throw new IllegalArgumentException("Nilai RPM harus antara 0 - 23200");
            }
            case "weight" -> {
                if (value < 0.5 || value > 250) throw new IllegalArgumentException("Nilai Weight harus antara 0.5 - 250 kg");
            }
        }
    }

    private static void validateUnit(String sensorType, String unit) {
        if (unit == null || unit.isBlank()) {
            throw new IllegalArgumentException("Satuan (unit) wajib diisi");
        }
        String expected = IotMonitoringService.unitFor(sensorType);
        if (!expected.equalsIgnoreCase(unit.trim())) {
            throw new IllegalArgumentException("Satuan untuk " + sensorType + " harus '" + expected + "' (ditemukan '" + unit + "')");
        }
    }

    private static double round1(double v) {
        return Math.round(v * 10.0) / 10.0;
    }

    private record ExportRow(
            Long logId,
            String recordedAt,
            String deviceId,
            String userName,
            String sensorType,
            double value,
            String unit,
            String dataSource,
            String status
    ) {}
}
