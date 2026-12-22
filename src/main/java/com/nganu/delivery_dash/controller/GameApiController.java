package com.nganu.delivery_dash.controller;

import jakarta.validation.Valid;
import com.nganu.delivery_dash.dto.request.RfidAuthRequest;
import com.nganu.delivery_dash.dto.request.RfidClaimRequest;
import com.nganu.delivery_dash.dto.request.SessionEndRequest;
import com.nganu.delivery_dash.dto.response.ApiResponse;
import com.nganu.delivery_dash.dto.response.AuthResponse;
import com.nganu.delivery_dash.dto.response.RfidScanResponse;
import com.nganu.delivery_dash.service.GameApiService;
import com.nganu.delivery_dash.security.TokenService;
import com.nganu.delivery_dash.service.RfidScanService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/game")
@RequiredArgsConstructor
public class GameApiController {

    private final GameApiService gameApiService;
    private final TokenService tokenService;
    private final RfidScanService rfidScanService;

    @Value("${game.reader-key:}")
    private String readerKey;

    // POST http://localhost:8080/api/game/auth
    @PostMapping("/auth")
    public ResponseEntity<AuthResponse> authRfid(
            @Valid @RequestBody RfidAuthRequest request,
            @RequestHeader(value = "X-Reader-Key", required = false) String key,
            @RequestHeader(value = "Authorization", required = false) String authorization) {
        if (authorization == null && (readerKey.isBlank() || key == null || !MessageDigest.isEqual(
                readerKey.getBytes(StandardCharsets.UTF_8), key.getBytes(StandardCharsets.UTF_8)))) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token atau kunci reader diperlukan");
        }
        var principal = authorization == null ? null : tokenService.requireBearer(authorization);
        AuthResponse response = gameApiService.authenticateAndStartSession(request, principal);
        return ResponseEntity.ok(response);
    }

    // 1a. Polling scan RFID terbaru dari MQTT untuk layar Tap RFID di Unity (tanpa UID)
    // GET http://localhost:8080/api/game/rfid/latest?after=0
    @GetMapping("/rfid/latest")
    public ResponseEntity<RfidScanResponse> latestRfidScan(@RequestParam(defaultValue = "0") long after) {
        return rfidScanService.latestForGame(after)
                .map(scan -> ResponseEntity.ok(RfidScanResponse.from(scan)))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    // 1a-2. Tukar scanId menjadi sesi permainan aktif (sekali pakai untuk game)
    // POST http://localhost:8080/api/game/rfid/claim
    @PostMapping("/rfid/claim")
    public ResponseEntity<AuthResponse> claimRfidScan(@Valid @RequestBody RfidClaimRequest request) {
        return ResponseEntity.ok(gameApiService.claimRfidScan(request.getScanId()));
    }

    // 1b. Cek sesi aktif saat ini (misal jika user memulai sesi lewat Web Dashboard)
    // GET http://localhost:8080/api/game/session/active
    @GetMapping("/session/active")
    public ResponseEntity<Map<String, Object>> getActiveSession() {
        return ResponseEntity.ok(gameApiService.getActiveSession());
    }

    // 1c. Data sensor terbaru & status sesi (opsional untuk Unity)
    // GET http://localhost:8080/api/game/session/{sessionId}/latest
    @GetMapping("/session/{sessionId}/latest")
    public ResponseEntity<Map<String, Object>> getLatestTelemetry(@PathVariable Long sessionId) {
        return ResponseEntity.ok(gameApiService.getLatestTelemetry(sessionId));
    }

    // 2. Endpoint Terima Ringkasan Akhir Game (Unity)
    // POST http://localhost:8080/api/game/session/{sessionId}/end
    @PostMapping("/session/{sessionId}/end")
    public ResponseEntity<ApiResponse> endSession(
            @PathVariable Long sessionId,
            @Valid @RequestBody SessionEndRequest request) { // Tambahkan @Valid
        ApiResponse response = gameApiService.endSession(sessionId, request);
        return ResponseEntity.ok(response);
    }
}
