package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.request.BuzzerCommandRequest;
import com.nganu.delivery_dash.dto.request.UpdateControlSettingRequest;
import com.nganu.delivery_dash.dto.response.SessionSummaryResponse;
import com.nganu.delivery_dash.entity.ControlCommandLog;
import com.nganu.delivery_dash.entity.ControlSetting;
import com.nganu.delivery_dash.entity.Session;
import com.nganu.delivery_dash.mqtt.MqttTestListener;
import com.nganu.delivery_dash.repository.SessionRepository;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.service.ControlService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Endpoint controlling buzzer & aturan otomatisasi. Khusus ADMIN (AuthInterceptor). */
@RestController
@RequestMapping("/api/iot/control")
@RequiredArgsConstructor
public class IotControlController {

    private final ControlService controlService;
    private final MqttTestListener mqttListener;
    private final SessionRepository sessionRepository;

    @GetMapping("/status")
    public Map<String, Object> status() {
        ControlSetting setting = controlService.getOrCreateSetting();
        Session active = sessionRepository.findActiveWithUser().stream().findFirst().orElse(null);

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("setting", setting);
        out.put("effectiveBpmThreshold", controlService.getEffectiveThreshold(setting, active != null ? active.getUser() : null));
        out.put("activeSession", active != null ? SessionSummaryResponse.from(active) : null);
        out.put("activeUserMaxHr", active != null ? active.getUser().getMaxHr() : null);
        out.put("mqtt", mqttListener.snapshot());
        out.put("history", controlService.getRecentHistory(30));
        return out;
    }

    @PutMapping("/settings")
    public ControlSetting updateSettings(@Valid @RequestBody UpdateControlSettingRequest request, AuthPrincipal admin) {
        return controlService.updateSettings(request, admin);
    }

    @PostMapping("/buzzer")
    public ControlCommandLog triggerBuzzer(@Valid @RequestBody BuzzerCommandRequest request, AuthPrincipal admin) {
        return controlService.sendManualBuzzerCommand(request.getCommand(), request.getReason(), admin);
    }

    @GetMapping("/history")
    public List<ControlCommandLog> history(@RequestParam(defaultValue = "50") int limit) {
        return controlService.getRecentHistory(limit);
    }
}
