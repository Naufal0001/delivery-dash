# DeliveryDash

Aplikasi monitoring aktivitas bersepeda statis yang terintegrasi dengan sensor IoT (BPM & RPM via MQTT), game Unity, dan web dashboard (React + Spring Boot + MySQL).

## Arsitektur Singkat

```text
Sensor + RFID Reader (ESP) ──(MQTT)──▶ Spring Boot (:8080) ◀──▶ MySQL (delivery_dash)
                                              ▲
                              ┌───────────────┴───────────────┐
                      REST API (/api/game/*)          REST API (/api/auth, /sessions, /users, /admin)
                              │                               │
                         Game Unity                   Web Dashboard React (:5173)
```

RFID reader (ESP32 + RC522) mengirim event ke topic MQTT yang sama dengan telemetry
(`itenas/d11/deliverydash/telemetry`) dalam bentuk payload RFID-only, sehingga tidak
perlu topic baru. Firmware ada di `firmware/rfid_reader/`.

Selain login RFID, dashboard dan game dapat dihubungkan lewat **kode pairing** sekali pakai:
user login di web, membuat kode, lalu memasukkan kode itu di Unity. Unity menukarnya menjadi
**token GAME** yang terikat ke satu sesi. Detailnya ada di bagian
[Menghubungkan Web ke Game](#menghubungkan-web-ke-game-pairing-code).

- **Backend**: Java 21, Spring Boot 4, Spring Data JPA, Eclipse Paho MQTT, BCrypt (`spring-security-crypto`), dan token HMAC-SHA256 stateless.
- **Frontend**: React 19, TypeScript, Vite.

## Cara Menjalankan

### 1. Backend dengan MySQL
Pastikan MySQL berjalan dan database `delivery_dash` tersedia (tabel dibuat/diperbarui otomatis oleh JPA).

```powershell
# Linux/macOS: ./mvnw spring-boot:run
.\mvnw.cmd spring-boot:run
```

### 2. Backend tanpa MySQL (Mode Demo / Development)
Menjalankan backend memakai database H2 in-memory dengan data seeder otomatis dan MQTT dimatikan (`profil test`). Data akan hilang saat aplikasi dihentikan.

```powershell
.\mvnw.cmd spring-boot:test-run
```

### 3. Frontend Web Dashboard
```powershell
cd frontend
npm install
npm run dev
```
Default akan berjalan di `http://localhost:5173` dan menghubungi `http://localhost:8080/api` (diatur di `frontend/.env`).

### 4. Menjalankan Test
Test berjalan memakai H2 in-memory sehingga tidak memerlukan server MySQL yang menyala.

```powershell
.\mvnw.cmd test
```

## Environment Variable

| Variabel | Default Lokal | Keterangan |
|---|---|---|
| `DB_URL` | `jdbc:mysql://localhost:3306/delivery_dash?useSSL=false&serverTimezone=Asia/Jakarta` | JDBC URL database MySQL |
| `DB_USERNAME` | `root` | Username database |
| `DB_PASSWORD` | *(kosong)* | Password database |
| `APP_AUTH_SECRET` | `dev-only-secret-ganti-lewat-env-APP_AUTH_SECRET` | Kunci penanda tangan token (minimal 32 karakter, **wajib diganti di produksi**) |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:*,http://127.0.0.1:*,http://192.168.*.*:*` | Pola origin browser yang diizinkan (dipisah koma) |
| `APP_TIMEZONE` | `Asia/Jakarta` | Zona waktu aplikasi & serialisasi JSON |
| `SHOW_SQL` | `false` | Tampilkan query SQL Hibernate di log (`true`/`false`) |
| `MQTT_ENABLED` | `true` | Aktifkan koneksi MQTT |
| `MQTT_BROKER` | `tcp://broker.hivemq.com:1883` | Alamat broker MQTT |
| `MQTT_TOPIC_DATA` | `itenas/d11/deliverydash/telemetry` | Topic telemetry + event RFID |
| `MQTT_TOPIC_STATUS` | `itenas/d11/deliverydash/status` | Topic status master |
| `MQTT_TOPIC_RFID` | *(kosong)* | Topic RFID terpisah (opsional; kosong = tidak dipakai) |
| `MQTT_RFID_FIELD` | `rfidUid` | Nama field UID di payload JSON |
| `MQTT_RFID_SECRET` | *(kosong)* | Jika diisi, payload RFID wajib menyertakan `secret` yang sama |
| `MQTT_QOS_DATA` | `1` | QoS subscription topic telemetry |
| `RFID_SCAN_TTL_SECONDS` | `60` | Masa berlaku scan untuk di-claim |
| `RFID_SCAN_DEBOUNCE_SECONDS` | `3` | UID sama dalam rentang ini diabaikan |
| `GAME_PAIRING_TTL_SECONDS` | `120` | Masa berlaku kode pairing web → game |
| `GAME_PAIRING_MAX_ATTEMPTS` | `5` | Batas percobaan kode salah per IP per menit |
| `GAME_PAIRING_CODE_LENGTH` | `6` | Panjang kode pairing |
| `GAME_TOKEN_TTL_HOURS` | `6` | Masa berlaku token GAME |
| `MQTT_TOPIC_GAME_EVENT` | `itenas/d11/deliverydash/game` | Topic event start/heartbeat/end dari Unity |

## Akun Bawaan (Seeder)

Jika tabel `admins` atau `users` masih kosong saat startup, backend membuat akun contoh berikut (password di-hash BCrypt):

| Role | Nama | Email | Password | RFID UID |
|---|---|---|---|---|
| `ADMIN` | Administrator DeliveryDash | `admin@deliverydash.com` | `admin123` | `RFID-ADMIN-01` |
| `USER` | Mas Ogi | `ogi@anu.com` | `ogi123` | `RFID-USER-01` |
| `USER` | Siti Aminah | `siti@deliverydash.com` | `user123` | *(tidak ada)* |

## Daftar Endpoint API

Endpoint terproteksi wajib menyertakan header:
```text
Authorization: Bearer <token>
```

### Tanpa Token (Publik / Perangkat & Game)
- `POST /api/auth/login` — Login manual satu pintu (User/Admin) dengan email & password, mengembalikan token.
- `POST /api/auth/rfid` — Login dashboard via RFID UID (fallback manual).
- `GET /api/auth/rfid/latest?after=0` — Scan RFID terbaru untuk halaman login (tanpa UID, `204` jika tidak ada).
- `POST /api/auth/rfid/claim` — Tukar `scanId` menjadi token login user (sekali pakai, `409` jika sudah dipakai/kedaluwarsa).
- `POST /api/game/auth` — Autentikasi RFID dari Unity, memulai/melanjutkan sesi, dan mengembalikan `gameToken`.
- `POST /api/game/pair` — Tukar kode pairing (dari web) menjadi `gameToken` + `sessionId` (sekali pakai).
- `GET /api/mqtt/status` — Status koneksi MQTT dan statistik payload terakhir (termasuk event game terakhir).

### Token USER (`/api/sessions/**`, `/api/users/**`, `/api/game/pairing`)
- `POST /api/sessions/start` — Memulai sesi baru atau melanjutkan sesi aktif milik user sendiri (`409 Conflict` jika sepeda dipakai user lain).
- `POST /api/game/pairing` — Membuat kode pairing game (sekali pakai, TTL pendek) untuk user yang login.
- `GET /api/game/pairing/{code}` — Status kode: `PENDING`, `CLAIMED` (+ `sessionId`), atau `EXPIRED`.
- `GET /api/sessions/active` — Cek sesi aktif milik user yang login (rekap live BPM, RPM, dan Weight).
- `GET /api/sessions/history?limit=50` — Riwayat sesi user yang sudah selesai/ditutup otomatis.
- `POST /api/sessions/{id}/stop` — Mengakhiri sesi aktif dan menghitung statistik BPM/RPM/Weight + estimasi kalori (Keytel/MET).
- `GET /api/sessions/{id}/latest` — Data sensor terbaru (BPM, RPM, Weight), estimasi kalori live, dan jumlah titik data sesi.
- `GET /api/sessions/{id}/chart` — Data grafik BPM & RPM sesi milik user.
- `GET /api/users/me` — Mengambil profil user yang login.
- `PUT /api/users/me` — Memperbarui data profil (nama, tanggal lahir, gender, berat, tinggi).
- `PUT /api/users/me/password` — Mengganti password akun.

### Token GAME (`/api/game/session/**`)
Diterbitkan oleh `POST /api/game/pair` atau `POST /api/game/auth` (role `GAME`, terikat ke satu sesi).
- `POST /api/game/session/{id}/end` — Mengakhiri sesi dari Unity beserta ringkasan & `deliveries`.
- `GET /api/game/session/{id}/chart` — Mengambil data grafik BPM & RPM sesi.

Token GAME tidak berlaku untuk endpoint dashboard, dan token dashboard (USER/ADMIN) tidak
berlaku untuk endpoint game.

### Token ADMIN (`/api/admin/**`)
- `GET /api/admin/overview` — Ringkasan total user, sesi, sesi aktif saat ini, dan status MQTT.
- `GET /api/admin/users` — Daftar seluruh akun user (termasuk `rfidUid`).
- `PUT /api/admin/users/{id}/active` — Mengaktifkan / menonaktifkan akun user (`{"isActive": true|false}`).
- `GET /api/admin/rfid/latest?after=0` — Scan RFID terbaru untuk mode daftar kartu (UID lengkap, `204` jika tidak ada).
- `PUT /api/admin/users/{id}/rfid` — Daftarkan / ganti kartu RFID user (`{"rfidUid": "A1B2C3D4"}`).
- `DELETE /api/admin/users/{id}/rfid` — Lepas kartu RFID dari user.
- `GET /api/admin/sessions?limit=50` — Daftar seluruh sesi terbaru.
- `POST /api/admin/sessions/{id}/stop` — Mengakhiri sesi aktif secara paksa.
- `GET /api/admin/system-logs?limit=50` — Log kejadian sistem (putus MQTT, telemetri tidak valid, sesi ditinggalkan).

## Login RFID (ESP32 + RC522)

Alur:

1. Admin membuka **Admin Panel → Users → Daftarkan/Ganti RFID**.
2. Kartu ditempel ke reader; UID muncul otomatis di panel.
3. Admin klik **Simpan** (`PUT /api/admin/users/{id}/rfid`).
4. Di halaman login, cukup tempel kartu — halaman polling scan dan langsung login tanpa perlu membuka tab RFID.
5. Scan hanya bisa dipakai sekali dan kedaluwarsa setelah 60 detik.

Payload dari firmware ke topic telemetry:

```json
{"rfidUid":"A1B2C3D4","secret":"RAHASIA_KAMU"}
```

Backend membedakan tiga jenis pesan pada topic yang sama:

| Isi payload | Aksi |
|---|---|
| Ada `rfidUid`, tanpa `bpm`/`rpm` | Rekam scan RFID, tidak disimpan sebagai log sensor |
| Ada `rfidUid` + `bpm`/`rpm` | Rekam scan + simpan telemetry |
| Hanya `bpm`/`rpm` | Telemetry seperti biasa |

Catatan:
- Auto-login RFID hanya untuk **user**; admin tetap login dengan email & password.
- UID disamarkan di log dan `/api/mqtt/status`.
- Jika `MQTT_RFID_SECRET` diisi, payload RFID tanpa `secret` yang cocok akan diabaikan.
- Broker HiveMQ publik: gunakan secret dan jangan mengekspos backend ke internet.
- Firmware lengkap + wiring ada di [`firmware/README.md`](firmware/README.md).

## Menghubungkan Web ke Game (Pairing Code)

Alur:

1. User login di web dashboard (token USER).
2. Web memanggil `POST /api/game/pairing` → menerima kode sekali pakai (default 6 karakter, berlaku 120 detik).
3. Web melakukan polling `GET /api/game/pairing/{code}` untuk melihat status `PENDING`/`CLAIMED`/`EXPIRED`.
4. Di layar Unity, pemain memasukkan kode tersebut.
5. Unity memanggil `POST /api/game/pair` dengan kode → backend memvalidasi, memulai/melanjutkan sesi,
   lalu mengembalikan `gameToken` + `sessionId` + profil singkat user.
6. Unity memakai `Authorization: Bearer <gameToken>` untuk `.../end` dan `.../chart`.
7. (Opsional) Unity mem-publish event ke MQTT `itenas/d11/deliverydash/game` agar website/petugas
   tahu game mulai/selesai. Event MQTT **bukan** pengganti autentikasi.

Contoh Respons `POST /api/game/pair`:

```json
{
  "gameToken": "eyJzdWIiOjIsInJvbGUiOiJHQU1FIiwic2lkIjo1LCJleHAiOjE3OTk5OTk5OTl9.signature",
  "sessionId": 5,
  "userId": 2,
  "name": "Siti Aminah",
  "resumed": false,
  "message": "Berhasil terhubung, sesi permainan dimulai"
}
```

Contoh event MQTT dari Unity (tanpa token/UID — broker publik tidak aman untuk rahasia):

```json
{"type":"start","sessionId":5}
{"type":"heartbeat","sessionId":5}
{"type":"end","sessionId":5}
```

Catatan integrasi Unity:
- Simpan `gameToken` **di memory**, jangan di berkas/PlayerPrefs, dan jangan kirim lewat MQTT.
- Kalau `startSession` gagal karena sepeda sedang dipakai user lain, backend mengembalikan `409`;
  kode **tidak** dikonsumsi sehingga masih bisa dicoba lagi selama belum kedaluwarsa.
- `POST /api/game/auth` (RFID) tetap tersedia dan sekarang juga mengembalikan `gameToken`.

## Catatan Penting
- **Endpoint `/api/game/session/**` dilindungi token GAME.** Endpoint `/api/game/auth` (RFID) dan
  `/api/game/pair` tetap publik; `/api/game/pairing/**` khusus token USER.
- **Migrasi password otomatis**: Password lama yang masih tersimpan sebagai plain-text di database tetap dapat dipakai untuk login satu kali, lalu otomatis di-upgrade ke hash BCrypt.
- **Foto profil**: Disimpan lokal di browser (`localStorage`), sedangkan data profil utama dan riwayat sesi tersimpan penuh di database server.
