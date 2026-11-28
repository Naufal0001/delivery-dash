/*
 * DeliveryDash - RFID reader (ESP32 + RC522)
 *
 * Saat kartu ditempel, kirim payload RFID-only ke topic telemetry:
 *   {"rfidUid":"A1B2C3D4","secret":"RAHASIA_KAMU"}
 *
 * Backend akan mendeteksi pesan ini sebagai event RFID dan tidak
 * menyimpannya sebagai log sensor.
 *
 * Library yang dibutuhkan (Arduino Library Manager):
 *   - MFRC522 by GithubCommunity
 *   - PubSubClient by Nick O'Leary
 *
 * Wiring RC522 -> ESP32:
 *   SDA/SS  -> GPIO 5
 *   SCK     -> GPIO 18
 *   MOSI    -> GPIO 23
 *   MISO    -> GPIO 19
 *   RST     -> GPIO 4
 *   VCC     -> 3.3V (JANGAN 5V)
 *   GND     -> GND
 */

#include <SPI.h>
#include <MFRC522.h>
#include <WiFi.h>
#include <PubSubClient.h>

// ====== GANTI BAGIAN INI ======
const char* WIFI_SSID = "GANTI_NAMA_WIFI";
const char* WIFI_PASSWORD = "GANTI_PASSWORD_WIFI";

const char* MQTT_HOST = "broker.hivemq.com";
const int MQTT_PORT = 1883;

// Samakan dengan mqtt.topic.data di backend.
const char* MQTT_TOPIC = "itenas/d11/deliverydash/telemetry";

// Samakan dengan MQTT_RFID_SECRET di backend.
// Kosongkan ("") jika backend tidak memakai secret.
const char* RFID_SECRET = "RAHASIA_KAMU";
// ==============================

#define SS_PIN 5
#define RST_PIN 4

#define SCK_PIN 18
#define MISO_PIN 19
#define MOSI_PIN 23

const unsigned long DEBOUNCE_MS = 2500;

MFRC522 mfrc522(SS_PIN, RST_PIN);
WiFiClient espClient;
PubSubClient mqtt(espClient);

String lastUid = "";
unsigned long lastPublishAt = 0;
bool cardLatched = false;
String clientId;

void setup() {
  Serial.begin(115200);

  SPI.begin(SCK_PIN, MISO_PIN, MOSI_PIN, SS_PIN);
  mfrc522.PCD_Init();
  delay(50);

  clientId = "deliverydash-rfid-" + String((uint32_t)ESP.getEfuseMac(), HEX);

  Serial.println();
  Serial.println("DeliveryDash RFID reader");
  Serial.print("Client ID: ");
  Serial.println(clientId);

  connectWiFi();
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setBufferSize(256);
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }
  if (!mqtt.connected()) {
    connectMqtt();
  }
  mqtt.loop();

  readCard();
}

void connectWiFi() {
  Serial.print("Menghubungkan WiFi");
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  unsigned long started = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - started < 20000) {
    delay(500);
    Serial.print(".");
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println();
    Serial.print("WiFi tersambung, IP: ");
    Serial.println(WiFi.localIP());
  } else {
    Serial.println();
    Serial.println("WiFi gagal, coba lagi...");
  }
}

void connectMqtt() {
  while (!mqtt.connected()) {
    Serial.print("Menghubungkan MQTT...");
    if (mqtt.connect(clientId.c_str())) {
      Serial.println(" OK");
    } else {
      Serial.print(" gagal (state=");
      Serial.print(mqtt.state());
      Serial.println("), coba lagi 2 detik");
      delay(2000);
    }
  }
}

void readCard() {
  if (!mfrc522.PICC_IsNewCardPresent()) {
    cardLatched = false;
    return;
  }
  if (!mfrc522.PICC_ReadCardSerial()) {
    cardLatched = false;
    return;
  }

  String uid = readUid();

  mfrc522.PICC_HaltA();
  mfrc522.PCD_StopCrypto1();

  if (cardLatched && uid == lastUid) {
    return;
  }
  if (uid == lastUid && millis() - lastPublishAt < DEBOUNCE_MS) {
    return;
  }

  cardLatched = true;
  lastUid = uid;
  lastPublishAt = millis();

  publishRfid(uid);
}

String readUid() {
  String uid = "";
  for (byte i = 0; i < mfrc522.uid.size; i++) {
    if (mfrc522.uid.uidByte[i] < 0x10) {
      uid += "0";
    }
    uid += String(mfrc522.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  return uid;
}

void publishRfid(const String& uid) {
  String payload = "{\"rfidUid\":\"" + uid + "\",\"secret\":\"" + RFID_SECRET + "\"}";

  bool ok = mqtt.publish(MQTT_TOPIC, payload.c_str(), false);

  Serial.print("Kartu: ");
  Serial.print(uid);
  Serial.print(" -> ");
  Serial.println(ok ? "terkirim" : "GAGAL kirim");
}
