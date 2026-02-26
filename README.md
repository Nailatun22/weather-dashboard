# 🌡️ Mini Weather Station — PROJECT 02
### Realtime Sensor Data to Web Chart — DHT11 + Chart.js

---

## 📁 Struktur Project

```
mini-weather-station/
├── esp32/
│   └── esp32_dht11.ino          ← Kode untuk ESP32 (Arduino)
│
└── server/
    ├── server.js                ← Backend Node.js
    ├── package.json             ← Dependency config
    └── public/
        └── index.html           ← Dashboard frontend (Chart.js)
```

---

## ⚡ Cara Kerja Sistem

```
[DHT11 Sensor]
      ↓ (baca suhu & kelembaban)
[ESP32]
      ↓ (kirim via WebSocket JSON)
[Node.js Server]
      ↓ (teruskan via SSE)
[Browser Dashboard]
      ↓ (tampilkan di Chart.js)
```

---

## 🔌 Skema Wiring ESP32 + DHT11

```
DHT11 Sensor          ESP32
─────────────         ──────────────
VCC (pin 1)   ──→     3.3V atau 5V
DATA (pin 2)  ──→     GPIO 4
NC  (pin 3)   ──        (tidak dipakai)
GND (pin 4)   ──→     GND

Tambahkan resistor pull-up 10kΩ antara VCC dan DATA pin DHT11!
```

---

## 🚀 LANGKAH-LANGKAH MENJALANKAN

### STEP 1 — Persiapkan Arduino IDE untuk ESP32

1. Buka **Arduino IDE** (download di https://www.arduino.cc)
2. Pergi ke: **File → Preferences**
3. Di "Additional Board Manager URLs" tambahkan:
   ```
   https://raw.githubusercontent.com/espressif/arduino-esp32/gh-pages/package_esp32_index.json
   ```
4. Pergi ke: **Tools → Board → Boards Manager**
5. Cari "esp32", install **"esp32 by Espressif Systems"**

### STEP 2 — Install Library Arduino

Pergi ke **Sketch → Include Library → Manage Libraries**, install:
- ✅ **DHT sensor library** by Adafruit
- ✅ **Adafruit Unified Sensor** by Adafruit
- ✅ **WebSockets** by Markus Sattler
- ✅ **ArduinoJson** by Benoit Blanchon

### STEP 3 — Setup Node.js Server

```bash
# Pastikan Node.js sudah terinstall (https://nodejs.org)
node --version   # harus v16+ 

# Masuk ke folder server
cd mini-weather-station/server

# Install dependency
npm install

# Jalankan server
node server.js
```

Output yang muncul:
```
========================================
   Mini Weather Station - Node.js Server
========================================
[SERVER] Berjalan di: http://localhost:3000
[WS]     ESP32 connect ke: ws://localhost:3000/ws
[SSE]    Browser connect ke: http://localhost:3000/events
========================================
```

### STEP 4 — Cari IP Komputer Kamu

Kamu perlu IP address komputermu agar ESP32 bisa connect:

```bash
# Windows:
ipconfig
# Cari: IPv4 Address → misal: 192.168.1.100

# Linux/Mac:
ifconfig
# atau
hostname -I
```

### STEP 5 — Edit & Upload Kode ESP32

1. Buka file `esp32/esp32_dht11.ino` di Arduino IDE
2. Edit baris berikut:
   ```cpp
   const char* WIFI_SSID     = "NAMA_WIFI_KAMU";   // ← ganti
   const char* WIFI_PASSWORD = "PASSWORD_WIFI";     // ← ganti
   const char* SERVER_HOST   = "192.168.1.100";     // ← IP komputermu
   ```
3. Pilih board: **Tools → Board → ESP32 Arduino → ESP32 Dev Module**
4. Pilih port: **Tools → Port → COMx** (Windows) atau **/dev/ttyUSB0** (Linux/Mac)
5. Klik **Upload** (tombol panah)

### STEP 6 — Buka Dashboard

Buka browser dan akses:
```
http://localhost:3000
```

Kamu akan melihat dashboard real-time dengan:
- 🌡️ Temperatur terkini dengan color indicator
- 💧 Kelembaban terkini
- 📈 Live chart 60 detik terakhir
- 📋 Log data terbaru
- ⬇️ Tombol Export CSV

---

## 🧪 TESTING TANPA ESP32 (Mode Simulasi)

Jika belum punya hardware, buka file `server.js` dan uncomment blok simulasi:

```javascript
// Cari dan hapus comment /*  */ pada blok ini:
console.log('[SIM] Mode simulasi aktif - data palsu setiap 2 detik');
setInterval(() => {
  const temp     = 20 + Math.random() * 20;
  const humidity = 40 + Math.random() * 50;
  const dataPoint = addSensorData(temp, humidity);
  broadcastToSSE({ type: 'sensor_data', ...dataPoint });
}, 2000);
```

Lalu restart server: `node server.js`

---

## 🌐 API Endpoints

| Method | URL | Deskripsi |
|--------|-----|-----------|
| GET | `/` | Dashboard HTML |
| GET | `/events` | SSE stream (untuk browser) |
| GET | `/data` | JSON histori data |
| GET | `/export` | Download file CSV |
| GET | `/status` | Status server |
| WS | `ws://host/ws` | WebSocket (untuk ESP32) |

---

## ❓ Troubleshooting

**ESP32 tidak bisa connect WiFi:**
- Pastikan SSID & password benar
- ESP32 hanya support WiFi 2.4GHz (tidak support 5GHz)

**ESP32 tidak bisa connect ke server:**
- Pastikan komputer dan ESP32 di jaringan WiFi yang sama
- Cek IP address komputer sudah benar di kode ESP32
- Pastikan server Node.js sudah berjalan (`node server.js`)
- Coba matikan firewall sementara untuk testing

**Dashboard tidak muncul data:**
- Cek apakah Node.js server berjalan
- Buka browser DevTools (F12) → Console, lihat pesan error
- Coba akses `http://localhost:3000/status` untuk cek status server

**Sensor DHT11 error "Gagal membaca":**
- Cek koneksi kabel (VCC, DATA, GND)
- Pastikan ada resistor pull-up 10kΩ
- Coba ganti pin GPIO di kode jika masih gagal

---

## 📚 Konsep yang Dipelajari

1. **Array & Object** — Menyimpan data histori sensor dalam array of objects
2. **setInterval / millis()** — Membaca sensor secara periodik
3. **WebSocket** — Komunikasi real-time ESP32 ↔ Server
4. **SSE (Server-Sent Events)** — Push data server → browser tanpa polling
5. **Chart.js** — Visualisasi data time-series yang interaktif
6. **DOM Manipulation** — Update UI secara dinamis dengan JavaScript
7. **JSON** — Format pertukaran data antar komponen
8. **CSV Export** — Mengubah array data menjadi file yang bisa didownload
