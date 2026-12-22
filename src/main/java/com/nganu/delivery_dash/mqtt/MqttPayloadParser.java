package com.nganu.delivery_dash.mqtt;

import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;

import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Parser payload MQTT yang mendukung dua format:
 * 1) JSON object, mis. {@code {"v":1,"bpm":80,"rpm":60,"rfidUid":"A1B2C3D4"}}
 * 2) CSV key=value, mis. {@code D,v=1,pot=0,bpm=80,link=1,rfid=A1B2C3D4,session=1,rpm=60,weight=65000}
 */
public final class MqttPayloadParser {

    private static final JsonParser JSON_PARSER = JsonParserFactory.getJsonParser();

    /** Field yang nilainya wajib tetap String (mis. UID RFID bisa berupa angka murni). */
    private static final Set<String> STRING_KEYS = Set.of(
            "rfid", "rfiduid", "rfid_uid", "carduid", "secret", "deviceid"
    );

    private MqttPayloadParser() {
    }

    /** Parse payload ke Map; mengembalikan null jika tidak valid. */
    public static Map<String, Object> parseOrNull(String payload) {
        if (payload == null) {
            return null;
        }
        String trimmed = payload.trim();
        if (trimmed.isEmpty()) {
            return null;
        }
        if (trimmed.startsWith("{")) {
            try {
                return JSON_PARSER.parseMap(trimmed);
            } catch (RuntimeException e) {
                return null;
            }
        }
        return parseKeyValueCsv(trimmed);
    }

    /** Parse payload ke Map; melempar IllegalArgumentException jika tidak valid. */
    public static Map<String, Object> parse(String payload) {
        Map<String, Object> parsed = parseOrNull(payload);
        if (parsed == null) {
            throw new IllegalArgumentException("Cannot parse payload (expected JSON or key=value CSV)");
        }
        return parsed;
    }

    private static Map<String, Object> parseKeyValueCsv(String trimmed) {
        String[] parts = trimmed.split(",");
        Map<String, Object> map = new LinkedHashMap<>();
        for (String part : parts) {
            int eq = part.indexOf('=');
            if (eq <= 0) {
                // Token prefix seperti "D" diabaikan
                continue;
            }
            String key = part.substring(0, eq).trim();
            String rawVal = part.substring(eq + 1).trim();
            if (key.isEmpty()) {
                continue;
            }
            map.put(key, convertValue(key, rawVal));
        }
        return map.isEmpty() ? null : map;
    }

    private static Object convertValue(String key, String rawVal) {
        if (rawVal.isEmpty()) {
            return "";
        }
        if (STRING_KEYS.contains(key.toLowerCase(Locale.ROOT))) {
            return rawVal;
        }
        try {
            if (!rawVal.contains(".") && !rawVal.contains("e") && !rawVal.contains("E")) {
                long l = Long.parseLong(rawVal);
                if (l >= Integer.MIN_VALUE && l <= Integer.MAX_VALUE) {
                    return (int) l;
                }
                return l;
            }
            return Double.parseDouble(rawVal);
        } catch (NumberFormatException ignored) {
            return rawVal;
        }
    }
}
