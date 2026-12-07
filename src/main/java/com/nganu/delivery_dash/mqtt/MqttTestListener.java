package com.nganu.delivery_dash.mqtt;

import com.nganu.delivery_dash.service.RfidScanService;
import com.nganu.delivery_dash.service.SystemLogService;
import com.nganu.delivery_dash.service.TelemetryService;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.eclipse.paho.client.mqttv3.IMqttActionListener;
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.IMqttToken;
import org.eclipse.paho.client.mqttv3.MqttAsyncClient;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParser;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicLong;

@Slf4j
@Component
@RequiredArgsConstructor
public class MqttTestListener implements MqttCallbackExtended {

    @Value("${mqtt.enabled:true}")
    private boolean enabled;
    @Value("${mqtt.broker:tcp://broker.mosquitto.com:1883}")
    private String broker;
    @Value("${mqtt.topic.data:itenas/d11/deliverydash/telemetry}")
    private String topicData;
    @Value("${mqtt.topic.status:itenas/d11/deliverydash/status}")
    private String topicStatus;
    @Value("${mqtt.topic.rfid:}")
    private String topicRfid;
    @Value("${mqtt.rfid.field:rfidUid}")
    private String rfidField;
    @Value("${mqtt.rfid.secret:}")
    private String rfidSecret;
    @Value("${mqtt.qos.data:1}")
    private int qosData;

    private final TelemetryService telemetryService;
    private final SystemLogService systemLogService;
    private final RfidScanService rfidScanService;
    private final JsonParser jsonParser = JsonParserFactory.getJsonParser();
    @Value("${mqtt.topic.control:itenas/d11/deliverydash/control}")
    private String topicControl;
    @Value("${mqtt.topic.control-ack:itenas/d11/deliverydash/control/ack}")
    private String topicControlAck;
    @Value("${mqtt.topic.game-event:itenas/d11/deliverydash/game}")
    private String topicGameEvent;

    private final ApplicationEventPublisher eventPublisher;
    private final ExecutorService dbWorker = Executors.newSingleThreadExecutor();
    private final AtomicLong savedCount = new AtomicLong();
    private final AtomicLong rfidScanCount = new AtomicLong();
    private volatile String lastResult = "none yet";

    private volatile MqttAsyncClient client;
    private volatile boolean stopping = false;

    private volatile String masterStatus = "unknown";
    private volatile String lastPayload = null;
    private volatile Instant lastMessageAt = null;
    private volatile String lastRfidUidMasked = null;
    private volatile Instant lastRfidAt = null;
    private final AtomicLong messageCount = new AtomicLong();

    private volatile String lastGameEvent = null;
    private volatile Instant lastGameEventAt = null;
    private final AtomicLong gameEventCount = new AtomicLong();

    @PostConstruct
    public void start() {
        topicData = topicData.trim();
        topicStatus = topicStatus.trim();
        topicControl = topicControl.trim();
        topicControlAck = topicControlAck.trim();
        topicGameEvent = topicGameEvent == null ? "" : topicGameEvent.trim();
        broker = broker.trim();
        topicRfid = topicRfid == null ? "" : topicRfid.trim();
        rfidField = (rfidField == null || rfidField.isBlank()) ? "rfidUid" : rfidField.trim();
        rfidSecret = rfidSecret == null ? "" : rfidSecret.trim();

        // Jika topic RFID disamakan dengan topic telemetry/status, anggap tidak ada topic terpisah.
        if (topicRfid.equals(topicData) || topicRfid.equals(topicStatus)) {
            topicRfid = "";
        }

        if (!enabled) {
            log.info("[mqtt] disabled (mqtt.enabled=false)");
            return;
        }
        Thread t = new Thread(this::connectLoop, "mqtt-connect");
        t.setDaemon(true);
        t.start();
    }

    private void connectLoop() {
        try {
            String clientId = "d11-backend-" + UUID.randomUUID().toString().substring(0, 8);
            client = new MqttAsyncClient(broker, clientId, new MemoryPersistence());
            client.setCallback(this);

            MqttConnectOptions opt = new MqttConnectOptions();
            opt.setCleanSession(true);
            opt.setAutomaticReconnect(true);
            opt.setConnectionTimeout(10);
            opt.setKeepAliveInterval(30);

            while (!stopping) {
                try {
                    log.info("[mqtt] connecting to {} as {}", broker, clientId);
                    client.connect(opt).waitForCompletion(15000);
                    return;
                } catch (MqttException e) {
                    log.warn("[mqtt] connect failed: {} (retry in 5s)", e.getMessage());
                    Thread.sleep(5000);
                }
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
        } catch (MqttException e) {
            log.error("[mqtt] cannot create client: {}", e.getMessage());
        }
    }

    @PreDestroy
    public void stop() {
        stopping = true;
        try {
            if (client != null) {
                if (client.isConnected()) {
                    client.disconnect().waitForCompletion(3000);
                }
                client.close();
            }
        } catch (MqttException ignored) {
        }
        dbWorker.shutdown();
    }

    @Override
    public void connectComplete(boolean reconnect, String serverURI) {
        List<String> topics = new ArrayList<>();
        List<Integer> qos = new ArrayList<>();
        topics.add(topicData);
        qos.add(Math.max(0, Math.min(1, qosData)));
        topics.add(topicStatus);
        qos.add(1);
        if (!topicRfid.isEmpty()) {
            topics.add(topicRfid);
            qos.add(1);
        }
        if (!topicControlAck.isEmpty()) {
            topics.add(topicControlAck);
            qos.add(1);
        }
        if (!topicGameEvent.isEmpty()) {
            topics.add(topicGameEvent);
            qos.add(1);
        }

        String[] topicArr = topics.toArray(new String[0]);
        int[] qosArr = qos.stream().mapToInt(Integer::intValue).toArray();

        log.info("[mqtt] connected to {} (reconnect={}) | subscribing to {}",
                serverURI, reconnect, String.join(", ", topics));
        if (reconnect) {
            dbWorker.submit(() -> systemLogService.record(SystemLogService.MQTT_CONNECTED, "Tersambung kembali ke " + serverURI));
        }
        try {
            client.subscribe(topicArr, qosArr, null, new IMqttActionListener() {
                @Override
                public void onSuccess(IMqttToken asyncActionToken) {
                    log.info("[mqtt] subscribed OK -> {}", String.join(", ", topics));
                }

                @Override
                public void onFailure(IMqttToken asyncActionToken, Throwable exception) {
                    log.error("[mqtt] subscribe failed: {}", exception.getMessage());
                }
            });
        } catch (MqttException e) {
            log.error("[mqtt] subscribe exception: {}", e.getMessage());
        }
    }

    @Override
    public void connectionLost(Throwable cause) {
        String reason = cause == null ? "?" : cause.getMessage();
        log.warn("[mqtt] connection lost: {}", reason);
        dbWorker.submit(() -> systemLogService.record(SystemLogService.MQTT_DISCONNECT, "Koneksi broker terputus: " + reason));
    }

    @Override
    public void messageArrived(String topic, MqttMessage msg) {
        String text = new String(msg.getPayload(), StandardCharsets.UTF_8);

        if (topicStatus.equals(topic)) {
            if (!text.equals(masterStatus)) {
                dbWorker.submit(() -> systemLogService.record(SystemLogService.MASTER_STATUS, "Status master: " + text));
            }
            masterStatus = text;
            log.info("[mqtt] master status = {}", text);
            return;
        }

        if (topicControlAck.equals(topic)) {
            log.info("[mqtt] control ack = {}", text);
            dbWorker.submit(() -> eventPublisher.publishEvent(new MqttControlAckEvent(text)));
            return;
        }

        // Event dari game Unity (start/heartbeat/end). Hanya untuk notifikasi/real-time;
        // autentikasi tetap lewat REST /api/game/pair.
        if (!topicGameEvent.isEmpty() && topicGameEvent.equals(topic)) {
            lastGameEvent = truncate(text, 250);
            lastGameEventAt = Instant.now();
            gameEventCount.incrementAndGet();
            log.info("[mqtt] game event = {}", lastGameEvent);
            dbWorker.submit(() -> systemLogService.record(SystemLogService.GAME_SESSION,
                    "Game event: " + lastGameEvent));
            return;
        }

        Map<String, Object> map = parseJson(text);
        String safeText = sanitizePayload(text, map);

        lastPayload = safeText;
        lastMessageAt = Instant.now();
        long n = messageCount.incrementAndGet();
        log.debug("[mqtt] #{} topic='{}' payload={}", n, topic, safeText);

        // Topic RFID khusus (opsional): payload hanya berisi UID.
        if (!topicRfid.isEmpty() && topicRfid.equals(topic)) {
            String uid = extractRfid(map);
            if (uid != null) {
                recordRfid(uid, "topic-rfid");
            }
            return;
        }

        // Topic telemetry: bisa berisi sensor saja, RFID saja, atau keduanya.
        String rfidUid = extractRfid(map);
        if (rfidUid != null) {
            recordRfid(rfidUid, "telemetry");
        }
        if (rfidUid != null && !hasSensorData(map)) {
            // Pesan RFID-only: jangan diteruskan ke telemetry agar tidak tercatat invalid.
            return;
        }

        dbWorker.submit(() -> {
            String result = telemetryService.handlePayload(text);
            if ("saved".equals(result)) {
                savedCount.incrementAndGet();
            }
            if (!result.equals(lastResult)) {
                log.info("[telemetry] {}", result);
                if (result.startsWith("invalid") || result.startsWith("error")) {
                    systemLogService.record(SystemLogService.TELEMETRY_INVALID, result + " | payload=" + safeText);
                }
                lastResult = result;
            }
        });
    }

    @Override
    public void deliveryComplete(IMqttDeliveryToken token) {
    }

    private Map<String, Object> parseJson(String text) {
        try {
            return jsonParser.parseMap(text);
        } catch (RuntimeException e) {
            return null;
        }
    }

    private void recordRfid(String uid, String source) {
        long scanId = rfidScanService.record(uid);
        if (scanId > 0) {
            rfidScanCount.incrementAndGet();
            lastRfidUidMasked = RfidScanService.mask(uid);
            lastRfidAt = Instant.now();
            log.info("[rfid] scan #{} dari {} (uid={})", scanId, source, lastRfidUidMasked);
        }
    }

    private String extractRfid(Map<String, Object> map) {
        if (map == null) {
            return null;
        }
        String raw = firstString(map, rfidField, "rfidUid", "rfid_uid", "rfid", "cardUid");
        if (raw == null) {
            return null;
        }
        if (!rfidSecret.isEmpty()) {
            Object secret = map.get("secret");
            if (!(secret instanceof String s) || !rfidSecret.equals(s.trim())) {
                log.warn("[rfid] payload RFID diabaikan: secret tidak cocok");
                return null;
            }
        }
        String uid = RfidScanService.normalize(raw);
        if (uid == null) {
            log.warn("[rfid] UID tidak valid: {}", RfidScanService.mask(raw));
            return null;
        }
        return uid;
    }

    private static String firstString(Map<String, Object> map, String... keys) {
        for (String key : keys) {
            if (key == null || key.isBlank()) {
                continue;
            }
            Object value = map.get(key);
            if (value instanceof String s && !s.isBlank()) {
                return s;
            }
        }
        return null;
    }

    private static boolean hasSensorData(Map<String, Object> map) {
        if (map == null) {
            return false;
        }
        return isPositiveNumber(map.get("bpm")) || isPositiveNumber(map.get("rpm"));
    }

    private static boolean isPositiveNumber(Object value) {
        return value instanceof Number n && n.doubleValue() > 0;
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max);
    }

    /** Samarkan UID di payload yang ditampilkan lewat /api/mqtt/status. */
    private String sanitizePayload(String text, Map<String, Object> map) {
        if (map == null) {
            return text;
        }
        String raw = firstString(map, rfidField, "rfidUid", "rfid_uid", "rfid", "cardUid");
        if (raw == null) {
            return text;
        }
        String normalized = RfidScanService.normalize(raw);
        String masked = RfidScanService.mask(normalized != null ? normalized : raw.trim().toUpperCase(Locale.ROOT));
        return text.replace("\"" + raw + "\"", "\"" + masked + "\"");
    }

    /** Mengirim perintah/event ke klien game Unity via MQTT (opsional). */
    public boolean publishGameEvent(String jsonPayload) {
        if (!enabled || topicGameEvent.isEmpty() || client == null || !client.isConnected()) {
            log.warn("[mqtt] gagal publish game event (MQTT offline/nonaktif): {}", jsonPayload);
            return false;
        }
        try {
            MqttMessage msg = new MqttMessage(jsonPayload.getBytes(StandardCharsets.UTF_8));
            msg.setQos(1);
            client.publish(topicGameEvent, msg);
            log.info("[mqtt] published game event -> '{}' : {}", topicGameEvent, jsonPayload);
            return true;
        } catch (MqttException e) {
            log.error("[mqtt] publish game event failed: {}", e.getMessage());
            return false;
        }
    }

    /** Mengirim perintah kontrol aktuator (mis. buzzer) ke broker MQTT. */
    public boolean publishControl(String jsonPayload) {
        if (!enabled || client == null || !client.isConnected()) {
            log.warn("[mqtt] gagal publish kontrol (MQTT offline/nonaktif): {}", jsonPayload);
            return false;
        }
        try {
            MqttMessage msg = new MqttMessage(jsonPayload.getBytes(StandardCharsets.UTF_8));
            msg.setQos(1);
            client.publish(topicControl, msg);
            log.info("[mqtt] published control -> '{}' : {}", topicControl, jsonPayload);
            return true;
        } catch (MqttException e) {
            log.error("[mqtt] publish control failed: {}", e.getMessage());
            return false;
        }
    }

    public boolean isMqttConnected() {
        return enabled && client != null && client.isConnected();
    }

    public Map<String, Object> snapshot() {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("enabled", enabled);
        m.put("broker", broker);
        m.put("mqttConnected", client != null && client.isConnected());
        m.put("subscribedDataTopic", topicData);
        m.put("subscribedStatusTopic", topicStatus);
        m.put("subscribedRfidTopic", topicRfid.isEmpty() ? null : topicRfid);
        m.put("controlTopic", topicControl);
        m.put("controlAckTopic", topicControlAck);
        m.put("gameEventTopic", topicGameEvent.isEmpty() ? null : topicGameEvent);
        m.put("gameEventCount", gameEventCount.get());
        m.put("lastGameEvent", lastGameEvent);
        m.put("lastGameEventAt", lastGameEventAt == null ? null : lastGameEventAt.toString());
        m.put("masterStatus", masterStatus);
        m.put("messageCount", messageCount.get());
        m.put("lastMessageAt", lastMessageAt == null ? null : lastMessageAt.toString());
        m.put("lastPayload", lastPayload);
        m.put("savedToDb", savedCount.get());
        m.put("lastSaveResult", lastResult);
        m.put("rfidScanCount", rfidScanCount.get());
        m.put("lastRfidUid", lastRfidUidMasked);
        m.put("lastRfidAt", lastRfidAt == null ? null : lastRfidAt.toString());
        return m;
    }
}
