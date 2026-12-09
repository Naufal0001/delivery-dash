package com.nganu.delivery_dash.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import com.nganu.delivery_dash.dto.request.PairGameRequest;
import com.nganu.delivery_dash.dto.request.RfidAuthRequest;
import com.nganu.delivery_dash.dto.request.SessionEndRequest;
import com.nganu.delivery_dash.dto.response.ApiResponse;
import com.nganu.delivery_dash.dto.response.AuthResponse;
import com.nganu.delivery_dash.dto.response.ChartDataResponse;
import com.nganu.delivery_dash.dto.response.GameRfidListenResponse;
import com.nganu.delivery_dash.dto.response.GameRfidStatusResponse;
import com.nganu.delivery_dash.dto.response.PairResponse;
import com.nganu.delivery_dash.dto.response.PairingCodeResponse;
import com.nganu.delivery_dash.dto.response.PairingStatusResponse;
import com.nganu.delivery_dash.security.AuthPrincipal;
import com.nganu.delivery_dash.service.GameApiService;
import com.nganu.delivery_dash.service.GamePairingService;
import com.nganu.delivery_dash.service.GameRfidPairingService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/game")
@RequiredArgsConstructor
public class GameApiController {

    private final GameApiService gameApiService;
    private final GamePairingService gamePairingService;
    private final GameRfidPairingService gameRfidPairingService;

    // ============================================================
    // PAIRING CODE: web membuat kode, Unity menukar kode jadi token
    // ============================================================

    // 0. Buat kode pairing dari web dashboard (butuh token USER).
    // POST http://localhost:8080/api/game/pairing
    @PostMapping("/pairing")
    public ResponseEntity<PairingCodeResponse> createPairingCode(AuthPrincipal me) {
        if (me == null || !me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya akun USER yang bisa membuat kode game");
        }
        return ResponseEntity.ok(gamePairingService.create(me.id()));
    }

    // 0b. Cek status kode (web polling: PENDING / CLAIMED / EXPIRED).
    // GET http://localhost:8080/api/game/pairing/{code}
    @GetMapping("/pairing/{code}")
    public ResponseEntity<PairingStatusResponse> pairingStatus(@PathVariable String code, AuthPrincipal me) {
        if (me == null || !me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya akun USER yang bisa melihat kode game");
        }
        return ResponseEntity.ok(gamePairingService.status(me.id(), code));
    }

    // 0c. Tukar kode menjadi token GAME (dipanggil dari Unity, publik).
    // POST http://localhost:8080/api/game/pair
    @PostMapping("/pair")
    public ResponseEntity<PairResponse> pair(
            @Valid @RequestBody PairGameRequest request,
            HttpServletRequest httpRequest) {
        PairResponse response = gamePairingService.claim(request.getCode(), httpRequest.getRemoteAddr());
        return ResponseEntity.ok(response);
    }

    // ============================================================
    // TAP RFID DI WEB: web membuat listener, Unity mengambil token
    // ============================================================

    // 1. Web (token USER) membuat listener tap RFID.
    // POST http://localhost:8080/api/game/rfid/listen
    @PostMapping("/rfid/listen")
    public ResponseEntity<GameRfidListenResponse> createRfidListen(AuthPrincipal me) {
        if (me == null || !me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya akun USER yang bisa tap RFID");
        }
        return ResponseEntity.ok(gameRfidPairingService.createListener(me.id()));
    }

    // 2. Web polling status listener; CONNECTED berarti sesi sudah dimulai.
    // GET http://localhost:8080/api/game/rfid/listen/{listenId}
    @GetMapping("/rfid/listen/{listenId}")
    public ResponseEntity<GameRfidStatusResponse> rfidListenStatus(
            @PathVariable String listenId, AuthPrincipal me) {
        if (me == null || !me.isUser()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Hanya akun USER yang bisa tap RFID");
        }
        return ResponseEntity.ok(gameRfidPairingService.poll(me.id(), listenId));
    }

    // 3. Unity polling token sekali pakai (header X-Game-Device-Secret bila dikonfigurasi).
    // GET http://localhost:8080/api/game/rfid/device-pending -> 204 saat belum siap.
    @GetMapping("/rfid/device-pending")
    public ResponseEntity<PairResponse> rfidDevicePending(
            @RequestHeader(value = "X-Game-Device-Secret", required = false) String deviceSecret,
            HttpServletRequest httpRequest) {
        return gameRfidPairingService.claimForDevice(deviceSecret, httpRequest.getRemoteAddr())
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.noContent().build());
    }

    // ============================================================
    // AUTENTIKASI LAMA: RFID (tetap dipertahankan)
    // ============================================================

    // 1. Endpoint Autentikasi RFID
    // POST http://localhost:8080/api/game/auth
    @PostMapping("/auth")
    public ResponseEntity<AuthResponse> authRfid(
            @Valid @RequestBody RfidAuthRequest request) { // Tambahkan @Valid
        AuthResponse response = gameApiService.authenticateAndStartSession(request);
        return ResponseEntity.ok(response);
    }

    // 2. Endpoint Terima Ringkasan Akhir Game (Unity) - wajib token GAME.
    // POST http://localhost:8080/api/game/session/{sessionId}/end
    @PostMapping("/session/{sessionId}/end")
    public ResponseEntity<ApiResponse> endSession(
            @PathVariable Long sessionId,
            @Valid @RequestBody SessionEndRequest request,
            AuthPrincipal game) { // Tambahkan @Valid
        requireGameSession(game, sessionId);
        ApiResponse response = gameApiService.endSession(sessionId, request);
        return ResponseEntity.ok(response);
    }

    // 3. Endpoint Tarik Data Grafik - wajib token GAME.
    // GET http://localhost:8080/api/game/session/{sessionId}/chart
    @GetMapping("/session/{sessionId}/chart")
    public ResponseEntity<ChartDataResponse> getSessionChart(@PathVariable Long sessionId, AuthPrincipal game) {
        requireGameSession(game, sessionId);
        ChartDataResponse chartData = gameApiService.getChartData(sessionId);
        return ResponseEntity.ok(chartData);
    }

    /** Token GAME hanya boleh menyentuh sesi miliknya sendiri. */
    private static void requireGameSession(AuthPrincipal game, Long sessionId) {
        if (game == null || !game.isGame() || game.sessionId() == null || !game.sessionId().equals(sessionId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Token game tidak berlaku untuk sesi ini");
        }
    }
}
