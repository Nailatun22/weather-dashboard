/*
 * ============================================================
 *  Mini Weather Station — ESP32 + DHT11 Firmware
 *  PROJECT 02
 * ============================================================
 *  Cara kerja:
 *  - ESP32 connect ke WiFi
 *  - Baca suhu & kelembaban dari sensor DHT11 setiap 2 detik
 *  - Kirim data via WebSocket ke server Node.js
 *  - Format data: JSON  {"temp": 28.5, "humidity": 65.0, "timestamp": 1234567}
 * ============================================================
 *  Library yang dibutuhkan (install via Arduino Library Manager):
 *  - DHT sensor library by Adafruit
 *  - Adafruit Unified Sensor
 *  - WebSockets by Markus Sattler
 * ============================================================
 */

#include <WiFi.h>
#include <WebSocketsClient.h>
#include <DHT.h>
#include <ArduinoJson.h>

// ── Konfigurasi WiFi ─────────────────────────────────────────
const char* WIFI_SSID     = "NAMA_WIFI_KAMU";   // ← Ganti ini
const char* WIFI_PASSWORD = "PASSWORD_WIFI";     // ← Ganti ini

// ── Konfigurasi Server Node.js ────────────────────────────────
const char* SERVER_HOST = "192.168.1.100";  // ← IP komputer yang menjalankan Node.js
const int   SERVER_PORT = 3000;
const char* SERVER_PATH = "/ws";

// ── Konfigurasi Sensor DHT11 ──────────────────────────────────
#define DHT_PIN  4        // GPIO4 ESP32 terhubung ke DATA pin DHT11
#define DHT_TYPE DHT11

DHT dht(DHT_PIN, DHT_TYPE);
WebSocketsClient webSocket;

bool wsConnected = false;
unsigned long lastReadTime = 0;
const unsigned long READ_INTERVAL = 2000; // baca sensor setiap 2 detik

// ── Callback WebSocket ────────────────────────────────────────
void webSocketEvent(WStype_t type, uint8_t* payload, size_t length) {
  switch (type) {
    case WStype_DISCONNECTED:
      Serial.println("[WS] Disconnected dari server");
      wsConnected = false;
      break;

    case WStype_CONNECTED:
      Serial.printf("[WS] Connected ke: %s\n", payload);
      wsConnected = true;
      // Kirim pesan identifikasi
      webSocket.sendTXT("{\"type\":\"identify\",\"device\":\"ESP32-WeatherStation\"}");
      break;

    case WStype_TEXT:
      Serial.printf("[WS] Pesan dari server: %s\n", payload);
      break;

    case WStype_ERROR:
      Serial.println("[WS] Error!");
      break;
  }
}

// ── Setup ─────────────────────────────────────────────────────
void setup() {
  Serial.begin(115200);
  Serial.println("\n========================================");
  Serial.println("   Mini Weather Station - ESP32");
  Serial.println("========================================");

  // Init sensor DHT11
  dht.begin();
  Serial.println("[DHT] Sensor DHT11 diinisialisasi");

  // Connect WiFi
  Serial.printf("[WiFi] Menghubungkan ke: %s\n", WIFI_SSID);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);

  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
    attempts++;
    if (attempts > 30) {
      Serial.println("\n[WiFi] Gagal connect! Restart...");
      ESP.restart();
    }
  }

  Serial.println("\n[WiFi] Terhubung!");
  Serial.printf("[WiFi] IP Address: %s\n", WiFi.localIP().toString().c_str());

  // Setup WebSocket
  webSocket.begin(SERVER_HOST, SERVER_PORT, SERVER_PATH);
  webSocket.onEvent(webSocketEvent);
  webSocket.setReconnectInterval(3000); // reconnect setiap 3 detik jika putus
  Serial.printf("[WS] Menghubungkan ke server: %s:%d\n", SERVER_HOST, SERVER_PORT);
}

// ── Loop ──────────────────────────────────────────────────────
void loop() {
  webSocket.loop(); // harus dipanggil terus agar WebSocket tetap aktif

  unsigned long now = millis();

  // Baca sensor setiap READ_INTERVAL milliseconds
  if (now - lastReadTime >= READ_INTERVAL) {
    lastReadTime = now;
    readAndSendSensorData();
  }
}

// ── Fungsi baca sensor & kirim data ──────────────────────────
void readAndSendSensorData() {
  float humidity    = dht.readHumidity();
  float temperature = dht.readTemperature(); // Celsius

  // Cek apakah pembacaan valid
  if (isnan(humidity) || isnan(temperature)) {
    Serial.println("[DHT] Gagal membaca sensor! Cek koneksi kabel.");
    return;
  }

  // Buat JSON payload
  StaticJsonDocument<128> doc;
  doc["type"]      = "sensor_data";
  doc["temp"]      = round(temperature * 10) / 10.0; // 1 desimal
  doc["humidity"]  = round(humidity * 10) / 10.0;
  doc["timestamp"] = millis();

  String jsonString;
  serializeJson(doc, jsonString);

  // Kirim ke server jika connected
  if (wsConnected) {
    webSocket.sendTXT(jsonString);
    Serial.printf("[SEND] Temp: %.1f°C | Humidity: %.1f%% | Data: %s\n",
                  temperature, humidity, jsonString.c_str());
  } else {
    Serial.printf("[WARN] WebSocket tidak terhubung. Data: %s\n", jsonString.c_str());
  }
}
