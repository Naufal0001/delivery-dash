package com.nganu.delivery_dash.mqtt;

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
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.LinkedHashMap;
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
    @Value("${mqtt.broker:tcp://broker.hivemq.com:1883}")
    private String broker;
    @Value("${mqtt.topic.data:itenas/d11/deliverydash/telemetry}")
    private String topicData;
    @Value("${mqtt.topic.status:itenas/d11/deliverydash/status}")
    private String topicStatus;
    @Value("${mqtt.topic.control:itenas/d11/deliverydash/control}")
    private String topicControl;
    @Value("${mqtt.topic.control-ack:itenas/d11/deliverydash/control/ack}")
    private String topicControlAck;

    private final TelemetryService telemetryService;
    private final SystemLogService systemLogService;
    private final ApplicationEventPublisher eventPublisher;
    private final ExecutorService dbWorker = Executors.newSingleThreadExecutor();
    private final AtomicLong savedCount = new AtomicLong();
    private volatile String lastResult = "none yet";

    private volatile MqttAsyncClient client;
    private volatile boolean stopping = false;

    private volatile String masterStatus = "unknown";
    private volatile String lastPayload = null;
    private volatile Instant lastMessageAt = null;
    private final AtomicLong messageCount = new AtomicLong();

    @PostConstruct
    public void start() {
        topicData = topicData.trim();
        topicStatus = topicStatus.trim();
        topicControl = topicControl.trim();
        topicControlAck = topicControlAck.trim();
        broker = broker.trim();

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
        log.info("[mqtt] connected to {} (reconnect={}) | subscribing to data='{}', status='{}', ack='{}'",
                serverURI, reconnect, topicData, topicStatus, topicControlAck);
        if (reconnect) {
            dbWorker.submit(() -> systemLogService.record(SystemLogService.MQTT_CONNECTED, "Tersambung kembali ke " + serverURI));
        }
        try {
            client.subscribe(
                    new String[] { topicData, topicStatus, topicControlAck },
                    new int[] { 0, 1, 1 },
                    null,
                    new IMqttActionListener() {
                        @Override
                        public void onSuccess(IMqttToken asyncActionToken) {
                            log.info("[mqtt] subscribed OK -> '{}', '{}' & '{}'", topicData, topicStatus, topicControlAck);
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
        lastPayload = text;
        lastMessageAt = Instant.now();
        long n = messageCount.incrementAndGet();
        log.debug("[mqtt] #{} topic='{}' payload={}", n, topic, text);

        dbWorker.submit(() -> {
            String result = telemetryService.handlePayload(text);
            if ("saved".equals(result)) {
                savedCount.incrementAndGet();
            }
            if (!result.equals(lastResult)) {
                log.info("[telemetry] {}", result);
                if (result.startsWith("invalid") || result.startsWith("error")) {
                    systemLogService.record(SystemLogService.TELEMETRY_INVALID, result + " | payload=" + text);
                }
                lastResult = result;
            }
        });
    }

    @Override
    public void deliveryComplete(IMqttDeliveryToken token) {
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
        m.put("controlTopic", topicControl);
        m.put("controlAckTopic", topicControlAck);
        m.put("masterStatus", masterStatus);
        m.put("messageCount", messageCount.get());
        m.put("lastMessageAt", lastMessageAt == null ? null : lastMessageAt.toString());
        m.put("lastPayload", lastPayload);
        m.put("savedToDb", savedCount.get());
        m.put("lastSaveResult", lastResult);
        return m;
    }
}
