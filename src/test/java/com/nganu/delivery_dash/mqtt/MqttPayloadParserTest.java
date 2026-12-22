package com.nganu.delivery_dash.mqtt;

import com.nganu.delivery_dash.service.RfidScanService;
import com.nganu.delivery_dash.service.SystemLogService;
import com.nganu.delivery_dash.service.TelemetryService;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.junit.jupiter.api.Test;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.charset.StandardCharsets;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

class MqttPayloadParserTest {

    @Test
    void parsesJsonPayload() {
        Map<String, Object> m = MqttPayloadParser.parse(
                "{\"v\":1,\"bpm\":82,\"rpm\":55.5,\"rfidUid\":\"A1B2C3D4\"}");
        assertThat(m.get("v")).isEqualTo(1);
        assertThat(m.get("bpm")).isEqualTo(82);
        assertThat(m.get("rpm")).isEqualTo(55.5);
        assertThat(m.get("rfidUid")).isEqualTo("A1B2C3D4");
    }

    @Test
    void parsesCsvKeyValuePayloadFromEsp32() {
        Map<String, Object> m = MqttPayloadParser.parse(
                "D,v=1,pot=0,bpm=88,link=1,rfid=0,session=1,rpm=62.5,weight=68.4");
        assertThat(m.get("v")).isEqualTo(1);
        assertThat(m.get("bpm")).isEqualTo(88);
        assertThat(m.get("link")).isEqualTo(1);
        assertThat(m.get("rfid")).isEqualTo("0");
        assertThat(m.get("rpm")).isEqualTo(62.5);
        assertThat(m.get("weight")).isEqualTo(68.4);
    }

    @Test
    void keepsNumericOnlyRfidAsStringInCsv() {
        Map<String, Object> m = MqttPayloadParser.parse(
                "D,v=1,pot=0,bpm=0,link=0,rfid=12345678,session=1,rpm=0,weight=0");
        assertThat(m.get("rfid")).isEqualTo("12345678");
    }

    @Test
    void rejectsGarbagePayload() {
        assertThat(MqttPayloadParser.parseOrNull("not-valid-payload")).isNull();
        assertThatThrownBy(() -> MqttPayloadParser.parse("not-valid-payload"))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void listenerIgnoresRfidZeroAndRecordsRealCsvRfid() {
        TelemetryService telemetryService = mock(TelemetryService.class);
        SystemLogService systemLogService = mock(SystemLogService.class);
        RfidScanService rfidScanService = new RfidScanService(60, 3);
        ApplicationEventPublisher publisher = mock(ApplicationEventPublisher.class);

        MqttTestListener listener = new MqttTestListener(
                telemetryService, systemLogService, rfidScanService, publisher);
        ReflectionTestUtils.setField(listener, "topicData", "itenas/d11/deliverydash/telemetry");
        ReflectionTestUtils.setField(listener, "topicStatus", "itenas/d11/deliverydash/status");
        ReflectionTestUtils.setField(listener, "topicRfid", "");
        ReflectionTestUtils.setField(listener, "topicControlAck", "itenas/d11/deliverydash/control/ack");
        ReflectionTestUtils.setField(listener, "rfidField", "rfidUid");
        ReflectionTestUtils.setField(listener, "rfidSecret", "");
        ReflectionTestUtils.setField(listener, "topicRfid", "bike/rfid");
        var replay = new MqttMessage("D,rfid=A1B2C3D4".getBytes(StandardCharsets.UTF_8));
        replay.setRetained(true);
        listener.messageArrived("bike/rfid", replay);
        listener.messageArrived("itenas/d11/deliverydash/telemetry", replay);
        assertThat(rfidScanService.latestForLogin(0)).isEmpty();

        listener.messageArrived("itenas/d11/deliverydash/telemetry",
                new MqttMessage("D,v=1,pot=0,bpm=0,link=0,rfid=0,session=1,rpm=0,weight=0"
                        .getBytes(StandardCharsets.UTF_8)));

        assertThat(rfidScanService.latestForLogin(0)).isEmpty();
        assertThat(listener.snapshot().get("rfidScanCount")).isEqualTo(0L);

        listener.messageArrived("itenas/d11/deliverydash/telemetry",
                new MqttMessage("D,v=1,pot=0,bpm=0,link=0,rfid=A1B2C3D4,session=1,rpm=0,weight=0"
                        .getBytes(StandardCharsets.UTF_8)));

        assertThat(rfidScanService.latestForLogin(0)).isPresent();
        assertThat(rfidScanService.latestForLogin(0).orElseThrow().uid()).isEqualTo("A1B2C3D4");
        assertThat(listener.snapshot().get("rfidScanCount")).isEqualTo(1L);
        assertThat(String.valueOf(listener.snapshot().get("lastPayload")))
                .doesNotContain("A1B2C3D4")
                .contains("rfid=A1B2****");
    }
}
