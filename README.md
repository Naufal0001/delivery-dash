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
perlu topic baru. Lihat [firmware dan wiring](firmware/README.md).

Pada telemetri MQTT, `weight` memakai gram (contoh `weight=2329` menjadi 2,329 kg).
Jika `weight` tidak ada atau bernilai null, backend membaca `weightKg` dalam kilogram.
Berat harus lebih dari 0 dan maksimal 250 kg. Jika berat kosong atau tidak valid,
backend menyimpan berat sebagai `null` dan tetap mencatat BPM dan RPM yang valid selama sesi aktif.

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
| `GAME_READER_KEY` | kosong | Kunci reader HTTP langsung. Kosong menonaktifkan jalur ini. |
| `ROLLER_RATIO` | `23.2` | Putaran roller per putaran roda |
| `WHEEL_CIRCUMFERENCE_M` | `2.086` | Keliling roda dalam meter |
| `MAX_RPM_GAP_SECONDS` | `10` | Jeda maksimum antarsampel untuk integrasi jarak dan kalori |
| `MQTT_RFID_FIELD` | `rfidUid` | Nama field UID di payload JSON |
| `MQTT_RFID_SECRET` | *(kosong)* | Jika diisi, payload RFID wajib menyertakan `secret` yang sama |
| `MQTT_QOS_DATA` | `1` | QoS subscription topic telemetry |
| `TELEMETRY_MIN_INTERVAL_MS` | `2000` | Interval agregasi log per sesi (BPM maksimum, RPM/berat terakhir). Perubahan status aktif RPM atau validitas BPM menutup interval lebih awal. `0` = simpan semua pesan |
| `TELEMETRY_FLUSH_INTERVAL_MS` | `2000` | Interval pengecekan/flush window yang belum tersimpan |
| `TELEMETRY_SESSION_CACHE_TTL_MS` | `1000` | Cache singkat lookup sesi aktif per pesan (`0` = nonaktif) |
| `TELEMETRY_SETTING_CACHE_TTL_MS` | `1000` | Cache singkat setting kontrol untuk evaluasi buzzer (`0` = nonaktif) |
| `TELEMETRY_RETENTION_DAYS` | `0` | Hapus log sensor lebih tua dari N hari (`0` = nonaktif) |
| `TELEMETRY_RETENTION_CRON` | `0 0 2 * * *` | Jadwal pembersihan log lama (cron Spring, 6 field) |
| `RFID_SCAN_TTL_SECONDS` | `60` | Masa berlaku scan untuk di-claim web/admin |
| `RFID_SCAN_GAME_TTL_SECONDS` | `15` | Masa berlaku scan agar diambil game Unity |
| `RFID_SCAN_DEBOUNCE_SECONDS` | `3` | UID sama dalam rentang ini diabaikan |

## Akun Bawaan (Seeder)

Saat startup, backend memastikan akun contoh berikut tersedia secara idempoten (jika email belum ada di tabel `admins`/`users`, akun dibuat dengan password di-hash BCrypt):

| Role | Nama | Email | Password | RFID UID |
|---|---|---|---|---|
| `ADMIN` | Administrator DeliveryDash | `admin@deliverydash.com` | `admin123` | `RFID-ADMIN-01` |
| `USER` | Mas Ogi | `ogi@anu.com` | `ogi123` | `982C69E7` |
| `USER` | Mas Jody | `jody@anu.com` | `jody123` | `D33D8981` |
| `USER` | Naubi | `naubi@anu.com` | `naubi123` | `D3422F52` |

## Daftar Endpoint API

Endpoint terproteksi wajib menyertakan header:
```text
Authorization: Bearer <token>
```

### Tanpa Token (Publik / Perangkat & Game)
- `POST /api/auth/login` — Login manual satu pintu (User/Admin) dengan email & password, mengembalikan token.
- `GET /api/auth/rfid/latest?after=0` — Scan RFID terbaru untuk halaman login (tanpa UID, `204` jika tidak ada).
- `POST /api/auth/rfid/claim` — Tukar `scanId` menjadi token login user (sekali pakai, `409` jika sudah dipakai/kedaluwarsa).
- `GET /api/game/rfid/latest?after=0` — Polling scan RFID terbaru dari MQTT untuk layar Tap RFID Unity (tanpa UID, `204` jika belum ada).
- `POST /api/game/rfid/claim` — Tukar `scanId` menjadi sesi permainan aktif untuk Unity (sekali pakai, terpisah dari claim web).
- `GET /api/game/session/active` — Cek sesi aktif sepeda saat ini (mis. jika sesi dimulai dari Web Dashboard).
- `GET /api/game/session/{id}/latest` — Data sensor terbaru dan status sesi untuk Unity.
- `POST /api/game/session/{id}/end` — Mengakhiri sesi dari Unity beserta ringkasan & `deliveries`.
- `GET /api/mqtt/status` — Status koneksi MQTT dan statistik payload terakhir.

### Token USER (`/api/sessions/**`, `/api/users/**`)
- `GET /api/sessions/preview` — Live Preview untuk satu akun USER saat sepeda bebas. Dashboard meminta data setiap 2 detik. Hanya pembacaan setelah pratinjau dibuka yang ditampilkan. Nilai tiap sensor kedaluwarsa setelah 10 detik dan akses dilepas setelah 10 detik tanpa permintaan. Statusnya `waiting`, `ready`, `offline`, atau `busy`. Pratinjau disimpan sementara di memori tanpa membuat sesi atau menulis log latihan.
- `GET /api/sessions/monitor` — Halaman BPM, RPM, berat, dan Semua Sensor menampilkan pratinjau saat sepeda bebas. Saat sesi aktif, hanya pemilik dan admin yang dapat memantau sesi. Grafik Live menampilkan maksimal 30 pembacaan berbeda per sensor selama halaman terbuka. Tab Historis hanya membaca data tersimpan.
- `POST /api/sessions/start` — Memulai sesi baru atau melanjutkan sesi aktif milik user sendiri (`409 Conflict` jika sepeda dipakai user lain).
- `GET /api/sessions/active` — Cek sesi aktif milik user yang login (rekap live BPM, RPM, dan Weight).
- `GET /api/sessions/history?limit=50` — Riwayat sesi user yang sudah selesai/ditutup otomatis.
- `POST /api/sessions/{id}/stop` — Mengakhiri sesi aktif dan menghitung statistik BPM/RPM/Weight + estimasi kalori (Keytel).
- `GET /api/sessions/calorie-estimate?targetKcal=300&bpm=140` — Estimasi durasi aktif dalam detik (`durationSec`) untuk akun pengguna. Target lebih dari 0 sampai 10.000 kcal, BPM bulat 90–200.
- `GET /api/sessions/{id}/latest` — Data sensor terbaru (BPM, RPM, Weight), estimasi kalori live, dan jumlah titik data sesi.
- `GET /api/sessions/{id}/chart` — Data grafik BPM & RPM sesi milik user.
- `GET /api/users/me` — Mengambil profil user yang login.
- `PUT /api/users/me` — Memperbarui data profil (nama, tanggal lahir, gender, berat, tinggi).
- `PUT /api/users/me/password` — Mengganti password akun.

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

## Kontrak API Unity (`/api/game/*`)

Unity berkomunikasi melalui HTTP REST. ESP32 mengirim BPM, RPM roller, dan berat melalui MQTT.

Nilai live tiap sensor kedaluwarsa secara terpisah setelah 10 detik. Setelah backend dimulai ulang, nilai live menunggu paket baru. Jarak dihitung dari sampel RPM tersimpan. Interval yang melebihi `MAX_RPM_GAP_SECONDS` dilewati seluruhnya. BPM valid atau RPM positif menjaga sesi tetap aktif.

`rpm`, `avgRpm`, dan `maxRpm` memakai RPM roller. Kategori grafik memakai RPM roda (RPM roller dibagi `ROLLER_RATIO`). Rasio ini tidak mengukur beban kayuhan.

Backend memakai Keytel (2005) untuk sesi dan kalkulator. Saat memulai sesi baru, backend memeriksa sampel terbaru tanpa menunggu paket tambahan.

- Mulai dari pembacaan terakhir yang berusia maksimal 2 detik, ambil sampel berturut-turut hingga terkumpul minimal 20 sampel dan rentang waktunya minimal 1 detik. Pada interval 50 ms diperlukan 21 sampel. Jeda antar-sampel lebih dari 250 ms (lima kali interval normal 50 ms) atau pergantian timbangan memulai rangkaian baru. Paket yang tiba setelah waktu mulai tidak memengaruhi hasil. Backend menyimpan maksimal 256 sampel.
- Semua sampel harus berasal dari timbangan yang sama (berdasarkan `deviceId`), masing-masing dalam rentang 20–250 kg. Tanpa `deviceId`, sistem menganggap perangkatnya sama. Paket MQTT bertanda `DUP` atau `RETAIN` dan paket tanpa berat tidak menambah sampel. Data pratinjau pengguna lain tidak boleh digunakan.
- Jika selisih maksimum dan minimum paling banyak 0,5 kg, gunakan median (rata-rata dua nilai tengah untuk jumlah genap). Jika syarat tidak terpenuhi, gunakan berat profil. Pembacaan nol atau rusak tidak boleh dilewati.

Berat ini disimpan sekali di `sessions.weight_kg` dan tidak berubah ketika sesi dilanjutkan. Pada endpoint `latest`, `calorieWeightKg` adalah berat awal sesi dan `weightKg` adalah berat sensor terkini. Kalkulator mandiri memakai berat profil. Usia dan jenis kelamin berasal dari profil. Kalkulator membagi target kalori dengan laju Keytel pada perkiraan BPM rata-rata, lalu membulatkan durasi ke atas dalam detik.

Kalori sesi hanya bertambah di antara dua sampel RPM tersimpan jika RPM mentah roller pada awal interval minimal 100 dan selisih waktunya tidak melebihi `MAX_RPM_GAP_SECONDS` (default 10 detik). Di bawah 100 RPM, akumulasi kalori dijeda. Ambang ini tidak memengaruhi jarak atau kecepatan. Kolom `sensor_logs.last_bpm` menyimpan BPM terakhir per interval agregasi, terpisah dari BPM maksimum. Nilai nol menandai sinyal BPM terputus. Kolom `sensor_logs.rpm_unavailable` membedakan sinyal roller terputus (`rpm=-1` atau `rpm=null`) dari paket tanpa field RPM. BPM di luar 90–200, terputus, atau kedaluwarsa setelah 10 detik menjeda perhitungan tanpa menghapus total. Tanpa interval valid atau profil lengkap, `caloriesKcal` bernilai `null`. Perubahan data profil yang memengaruhi rumus memicu penghitungan ulang sesi aktif. Estimasi belum divalidasi terhadap daya perangkat.

### Alur RFID → Game (Unity)

1. Pengguna menempelkan kartu ke RFID reader (ESP32 → MQTT → Backend).
2. Saat berada di layar **"Tap RFID"**, Unity melakukan polling ke `GET /api/game/rfid/latest?after=<lastScanId>` tiap ~1 detik.
3. Jika mendapat `200 OK` (`{"scanId": 5, "scannedAt": "..."}`), Unity memanggil `POST /api/game/rfid/claim` dengan body `{"scanId": 5}`.
4. Backend memvalidasi pengguna dan memulai/melanjutkan sesi, lalu mengembalikan respons `AuthResponse` (format sama dengan `/api/game/auth`).
5. Setelah mendapat `sessionId`, Unity memantau sensor lewat `GET /api/game/session/{id}/latest` dan mengakhiri permainan lewat `POST /api/game/session/{id}/end`.

Status respons umum:
- `204 No Content` pada `/rfid/latest` bila belum ada scan baru yang segar (batas kesegaran game default 15 detik, `RFID_SCAN_GAME_TTL_SECONDS`).
- `403 Forbidden` (akun tidak aktif), `404 Not Found` (RFID belum terdaftar), `409 Conflict` (scan sudah di-claim/kedaluwarsa, atau sepeda sedang dipakai user lain).
- Status claim web (`/api/auth/rfid/claim`) dan game (`/api/game/rfid/claim`) terpisah sehingga keduanya tidak saling mengambil scan.

Contoh referensi coroutine Unity C# (`UnityWebRequest`):
```csharp
IEnumerator PollRfidForGame(long lastScanId) {
    using var req = UnityWebRequest.Get($"{baseUrl}/api/game/rfid/latest?after={lastScanId}");
    yield return req.SendWebRequest();
    if (req.responseCode == 200) {
        var scan = JsonUtility.FromJson<RfidScanDto>(req.downloadHandler.text);
        // Lalu POST /api/game/rfid/claim dengan {"scanId": scan.scanId}
    }
}
```

### Login manual untuk bermain

1. Login dengan email dan password melalui `POST /api/auth/login`. Akun tanpa kartu tetap bisa membuka dashboard.
2. Saat pengguna memilih **Mulai Sesi**, ambil `GET /api/users/me` dengan header `Authorization: Bearer <token>`. Jika `rfidUid` kosong, minta pengguna menghubungi admin untuk mendaftarkan kartu.
3. Kirim `rfidUid` dari profil ke `POST /api/game/auth` dengan header yang sama. Backend menolak token tidak valid (401) dan kartu milik akun lain (403). Gunakan `sessionId` dan `startTime` dari respons untuk memulai atau melanjutkan permainan.

Jalur lama `POST /api/sessions/start` juga memerlukan kartu terdaftar pada akun. Untuk tap kartu, gunakan scan MQTT dan claim. Reader HTTP tepercaya dapat memakai header `X-Reader-Key` yang cocok dengan `GAME_READER_KEY` melalui HTTPS. Jangan menanam kunci di aplikasi web atau game yang didistribusikan. Permintaan tanpa token atau kunci yang sah mendapat 401.

### 1. Mulai / Lanjutkan Sesi Langsung (`POST /api/game/auth`)
Kirim token pengguna atau kunci reader bersama payload berikut.

```json
{ "rfidUid": "A1B2C3D4" }
```
Response `200 OK`:
```json
{
  "userId": 1,
  "name": "Mas Ogi",
  "sessionId": 15,
  "startTime": "2026-04-12T09:00:00",
  "resumed": false,
  "weightKg": 65.0,
  "maxHr": 198,
  "message": "Login berhasil, sesi permainan dimulai"
}
```
Error umum: `400` (`rfidUid` kosong/lebih dari 20 karakter), `403` (akun nonaktif), `404` (RFID tidak terdaftar), `409` (sepeda sedang dipakai user lain).

### 2. Cek Sesi Aktif (`GET /api/game/session/active`)
Response `200 OK`:
```json
{
  "active": true,
  "sessionId": 15,
  "userId": 1,
  "name": "Mas Ogi",
  "weightKg": 65.0,
  "maxHr": 198,
  "startTime": "2026-12-05T14:20:00",
  "durationSec": 45
}
```
Jika tidak ada sesi aktif, `active` bernilai `false` dan field lainnya `null`.

### 3. Akhiri Sesi (`POST /api/game/session/{sessionId}/end`)
Request:
```json
{
  "distanceM": 1250.5,
  "durationSec": 300,
  "totalScore": 350,
  "deliveries": [
    {
      "packageCode": "PKG-001",
      "startedAt": "2026-12-05T14:20:00",
      "deliveredAt": "2026-12-05T14:22:10",
      "status": "delivered",
      "distanceM": 600.0,
      "score": 200
    }
  ]
}
```
Catatan:
- `distanceM`, `durationSec`, `totalScore` wajib diisi (`>= 0`).
- Backend mempertahankan jarak positif dari Unity. Kirim `distanceM: 0` untuk memakai jarak dari sensor. Backend menghitung kalori dari log sensor dan mengabaikan `caloriesKcal` dari klien Unity lama. Statistik BPM dan RPM yang kosong atau nol dilengkapi dari log MQTT.
- Pada `deliveries`: `packageCode` (maks 30 karakter) dan `status` (maks 20 karakter, mis. `on_going`/`delivered`/`failed`) wajib diisi.
- Mengakhiri sesi yang sudah `completed`/`abandoned` akan mengembalikan `409 Conflict`.

## Catatan Penting
- Batasi akses jaringan ke endpoint game untuk polling, claim, dan akhir sesi karena endpoint tersebut tetap dapat diakses tanpa token pengguna.
- **Migrasi password otomatis**: Password lama yang masih tersimpan sebagai plain-text di database tetap dapat dipakai untuk login satu kali, lalu otomatis di-upgrade ke hash BCrypt.
- **Foto profil**: Disimpan lokal di browser (`localStorage`), sedangkan data profil utama dan riwayat sesi tersimpan penuh di database server.
