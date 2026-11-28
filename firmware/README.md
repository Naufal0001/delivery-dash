# Firmware RFID (ESP32 + RC522)

## Wiring

| RC522 | ESP32 |
|---|---|
| SDA / SS | GPIO 5 |
| SCK | GPIO 18 |
| MOSI | GPIO 23 |
| MISO | GPIO 19 |
| RST | GPIO 4 |
| VCC | 3.3V |
| GND | GND |

Jangan memberi VCC 5V ke RC522.

## Library Arduino

Install lewat Arduino IDE Library Manager:

- **MFRC522** by GithubCommunity
- **PubSubClient** by Nick O'Leary

Board: **ESP32 Dev Module**.

## Konfigurasi

Buka `rfid_reader.ino`, lalu ganti:

```cpp
const char* WIFI_SSID = "GANTI_NAMA_WIFI";
const char* WIFI_PASSWORD = "GANTI_PASSWORD_WIFI";
const char* RFID_SECRET = "RAHASIA_KAMU";
```

Pastikan topic dan secret sama dengan backend:

```properties
mqtt.topic.data=itenas/d11/deliverydash/telemetry
mqtt.rfid.secret=RAHASIA_KAMU
```

Kalau backend memakai `MQTT_RFID_SECRET`, isi `RFID_SECRET` di firmware dengan nilai yang sama.
Kalau backend tidak memakai secret, isi `RFID_SECRET = ""`.

## Format payload

Saat kartu ditempel, firmware mengirim:

```json
{"rfidUid":"A1B2C3D4","secret":"RAHASIA_KAMU"}
```

ke topic `itenas/d11/deliverydash/telemetry` (default).
Backend mengenali pesan ini sebagai event RFID dan tidak menyimpannya sebagai log sensor.

UID dikirim sebagai hex uppercase tanpa pemisah. Kartu MIFARE klasik 4 byte menghasilkan 8 karakter.

## Catatan QoS

PubSubClient hanya bisa publish QoS 0. Backend tetap subscribe dengan QoS 1, tetapi pesan dari firmware tetap QoS 0. Untuk tugas akhir ini biasanya cukup; kalau event hilang, tap kartu sekali lagi. Kalau butuh QoS 1 dari sisi publisher, gunakan library seperti `ArduinoMqttClient`.

## Tes tanpa hardware

Gunakan MQTTX atau MQTT Explorer:

- Topic: `itenas/d11/deliverydash/telemetry`
- Payload:

```json
{"rfidUid":"A1B2C3D4","secret":"RAHASIA_KAMU"}
```

Lalu buka halaman login web. Kartu harus sudah didaftarkan lewat panel admin supaya auto-login berhasil.
