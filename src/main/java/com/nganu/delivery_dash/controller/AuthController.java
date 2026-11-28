package com.nganu.delivery_dash.controller;

import com.nganu.delivery_dash.dto.request.ManualLoginRequest;
import com.nganu.delivery_dash.dto.request.RfidAuthRequest;
import com.nganu.delivery_dash.dto.request.RfidClaimRequest;
import com.nganu.delivery_dash.dto.response.LoginResponse;
import com.nganu.delivery_dash.dto.response.RfidScanResponse;
import com.nganu.delivery_dash.service.AuthService;
import com.nganu.delivery_dash.service.RfidScanService;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthController {

    private final AuthService authService;
    private final RfidScanService rfidScanService;

    // 1. Login Manual (Email & Password) - Utama
    @PostMapping("/login")
    public ResponseEntity<LoginResponse> loginManual(@Valid @RequestBody ManualLoginRequest request) {
        return ResponseEntity.ok(authService.loginManual(request));
    }

    // 2. Login RFID - Opsional
    @PostMapping("/rfid")
    public ResponseEntity<LoginResponse> loginRfid(@Valid @RequestBody RfidAuthRequest request) {
        return ResponseEntity.ok(authService.loginWithRfid(request));
    }

    // 3. Scan RFID terbaru untuk halaman login (tanpa UID)
    @GetMapping("/rfid/latest")
    public ResponseEntity<RfidScanResponse> latestRfidScan(@RequestParam(defaultValue = "0") long after) {
        return rfidScanService.latestForLogin(after)
                .map(scan -> ResponseEntity.ok(RfidScanResponse.from(scan)))
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    // 4. Tukar scanId menjadi token login (sekali pakai)
    @PostMapping("/rfid/claim")
    public ResponseEntity<LoginResponse> claimRfidScan(@Valid @RequestBody RfidClaimRequest request) {
        RfidScanService.Scan scan = rfidScanService.claim(request.getScanId())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.CONFLICT,
                        "Scan RFID tidak tersedia, sudah dipakai, atau kedaluwarsa"));
        return ResponseEntity.ok(authService.loginWithRfidUidForUser(scan.uid()));
    }
}