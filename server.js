/*
 * ============================================================
 *  Mini Weather Station — Node.js Backend Server
 *  PROJECT 02
 * ============================================================
 *  Cara kerja:
 *  1. Menerima data dari ESP32 via WebSocket (port 3000/ws)
 *  2. Meneruskan data ke browser via SSE (Server-Sent Events)
 *  3. Menyimpan histori 60 data terakhir di memory
 *  4. Menyediakan endpoint untuk export CSV
 *
 *  Endpoints:
 *  - WS  ws://localhost:3000/ws        ← ESP32 connect ke sini
 *  - GET http://localhost:3000/        ← Halaman dashboard
 *  - GET http://localhost:3000/events  ← SSE untuk browser
 *  - GET http://localhost:3000/data    ← JSON histori data
 *  - GET http://localhost:3000/export  ← Download CSV
 * ============================================================
 *  Cara install & jalankan:
 *  npm install
 *  node server.js
 * ============================================================
 */

const express    = require('express');
const http       = require('http');
const WebSocket  = require('ws');
const path       = require('path');

const app    = express();
const server = http.createServer(app);

// ── Konfigurasi ───────────────────────────────────────────────
const PORT        = 3000;
const MAX_HISTORY = 60; // simpan maksimal 60 data point

// ── Storage data di memory ────────────────────────────────────
let sensorHistory = [];   // array of { temp, humidity, timestamp, time }
let sseClients    = [];   // daftar browser yang sedang connect SSE

// ── Fungsi helper: format waktu ───────────────────────────────
function getCurrentTime() {
  const now = new Date();
  return now.toLocaleTimeString('id-ID', {
    hour:   '2-digit',
    minute: '2-digit',
    second: '2-digit'
  });
}

// ── Fungsi: tambah data ke histori ───────────────────────────
function addSensorData(temp, humidity) {
  const dataPoint = {
    temp:      parseFloat(temp.toFixed(1)),
    humidity:  parseFloat(humidity.toFixed(1)),
    timestamp: Date.now(),
    time:      getCurrentTime()
  };

  // Tambah ke array
  sensorHistory.push(dataPoint);

  // Batasi histori ke MAX_HISTORY data terakhir
  if (sensorHistory.length > MAX_HISTORY) {
    sensorHistory.shift(); // hapus data paling lama
  }

  console.log(`[DATA] ${dataPoint.time} | Temp: ${dataPoint.temp}°C | Humidity: ${dataPoint.humidity}%`);

  return dataPoint;
}

// ── Fungsi: broadcast ke semua SSE client ────────────────────
function broadcastToSSE(data) {
  const message = `data: ${JSON.stringify(data)}\n\n`;

  // Kirim ke semua browser yang terhubung
  sseClients = sseClients.filter(client => {
    try {
      client.write(message);
      return true; // client masih aktif
    } catch (err) {
      console.log('[SSE] Client disconnected');
      return false; // hapus dari list
    }
  });

  console.log(`[SSE] Broadcast ke ${sseClients.length} client(s)`);
}

// ────────────────────────────────────────────────────────────
//  WEBSOCKET SERVER — menerima data dari ESP32
// ────────────────────────────────────────────────────────────
const wss = new WebSocket.Server({ server, path: '/ws' });

wss.on('connection', (ws, req) => {
  const clientIP = req.socket.remoteAddress;
  console.log(`[WS] ESP32 terhubung dari: ${clientIP}`);

  ws.on('message', (rawMessage) => {
    try {
      const message = JSON.parse(rawMessage.toString());

      if (message.type === 'identify') {
        // Pesan identifikasi dari ESP32
        console.log(`[WS] Device terhubung: ${message.device}`);
        ws.send(JSON.stringify({ type: 'ack', status: 'connected' }));
        return;
      }

      if (message.type === 'sensor_data') {
        // Data sensor dari ESP32
        const { temp, humidity } = message;

        if (typeof temp !== 'number' || typeof humidity !== 'number') {
          console.warn('[WS] Data tidak valid:', message);
          return;
        }

        // Simpan ke histori & broadcast ke browser
        const dataPoint = addSensorData(temp, humidity);
        broadcastToSSE({ type: 'sensor_data', ...dataPoint });

        // Konfirmasi ke ESP32
        ws.send(JSON.stringify({ type: 'ack', received: true }));
      }

    } catch (err) {
      console.error('[WS] Error parsing message:', err.message);
    }
  });

  ws.on('close', () => {
    console.log(`[WS] ESP32 disconnected dari: ${clientIP}`);
  });

  ws.on('error', (err) => {
    console.error('[WS] Error:', err.message);
  });
});

// ────────────────────────────────────────────────────────────
//  REST API ENDPOINTS
// ────────────────────────────────────────────────────────────

// Serve file statis (HTML dashboard)
app.use(express.static(path.join(__dirname, 'public')));

// ── GET /events — SSE endpoint untuk browser ─────────────────
app.get('/events', (req, res) => {
  // Header untuk SSE
  res.setHeader('Content-Type',  'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection',    'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  // Daftarkan client
  sseClients.push(res);
  console.log(`[SSE] Browser terhubung. Total client: ${sseClients.length}`);

  // Kirim histori data yang ada saat browser pertama connect
  if (sensorHistory.length > 0) {
    const initMessage = `data: ${JSON.stringify({ type: 'init', history: sensorHistory })}\n\n`;
    res.write(initMessage);
  }

  // Kirim heartbeat setiap 30 detik agar koneksi tidak timeout
  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      clearInterval(heartbeat);
    }
  }, 30000);

  // Hapus dari list saat browser tutup tab
  req.on('close', () => {
    clearInterval(heartbeat);
    sseClients = sseClients.filter(c => c !== res);
    console.log(`[SSE] Browser disconnect. Sisa client: ${sseClients.length}`);
  });
});

// ── GET /data — Ambil histori data dalam format JSON ─────────
app.get('/data', (req, res) => {
  res.json({
    status:  'ok',
    count:   sensorHistory.length,
    history: sensorHistory,
    latest:  sensorHistory[sensorHistory.length - 1] || null
  });
});

// ── GET /export — Export data sebagai file CSV ───────────────
app.get('/export', (req, res) => {
  if (sensorHistory.length === 0) {
    return res.status(404).json({ error: 'Belum ada data untuk diekspor' });
  }

  // Buat konten CSV
  const csvHeader = 'Time,Temperature (°C),Humidity (%),Timestamp\n';
  const csvRows   = sensorHistory.map(d =>
    `${d.time},${d.temp},${d.humidity},${d.timestamp}`
  ).join('\n');

  const csvContent = csvHeader + csvRows;

  // Set header untuk download file
  const filename = `weather_data_${new Date().toISOString().slice(0,10)}.csv`;
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csvContent);

  console.log(`[EXPORT] CSV diekspor: ${sensorHistory.length} baris`);
});

// ── GET /status — Cek status server ──────────────────────────
app.get('/status', (req, res) => {
  res.json({
    status:        'running',
    esp32_clients: wss.clients.size,
    sse_clients:   sseClients.length,
    data_count:    sensorHistory.length,
    uptime_sec:    Math.floor(process.uptime())
  });
});

// ── SIMULASI DATA (jika tidak punya ESP32) ───────────────────
// Uncomment blok ini untuk testing tanpa hardware
/*
console.log('[SIM] Mode simulasi aktif - data palsu setiap 2 detik');
setInterval(() => {
  const temp     = 20 + Math.random() * 20;       // 20–40°C
  const humidity = 40 + Math.random() * 50;       // 40–90%
  const dataPoint = addSensorData(temp, humidity);
  broadcastToSSE({ type: 'sensor_data', ...dataPoint });
}, 2000);
*/

// ── Jalankan server ───────────────────────────────────────────
server.listen(PORT, () => {
  console.log('\n========================================');
  console.log('   Mini Weather Station - Node.js Server');
  console.log('========================================');
  console.log(`[SERVER] Berjalan di: http://localhost:${PORT}`);
  console.log(`[WS]     ESP32 connect ke: ws://localhost:${PORT}/ws`);
  console.log(`[SSE]    Browser connect ke: http://localhost:${PORT}/events`);
  console.log('========================================\n');
});
