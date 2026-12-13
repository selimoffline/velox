const http = require('http');
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const BASE_DIR = __dirname;
const PUBLIC_DIR = path.join(BASE_DIR, 'public');
const DATA_DIR = path.join(BASE_DIR, 'VeloxDrop_Dosyalari');
const META_FILE = path.join(DATA_DIR, 'liste.json');

if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const PORT = Number(process.env.VELOX_DROP_PORT || 47777);
const UDP_PORT = Number(process.env.VELOX_DROP_UDP_PORT || 47778);
const MAX_BODY = 1024 * 1024 * 1024; // 1 GB

let items = [];
function loadMeta() {
  try {
    const parsed = JSON.parse(fs.readFileSync(META_FILE, 'utf8'));
    items = Array.isArray(parsed) ? parsed : [];
  } catch {
    items = [];
  }
}
function saveMeta() {
  try {
    fs.writeFileSync(META_FILE, JSON.stringify(items, null, 2), 'utf8');
  } catch (e) {
    console.error('Liste kaydedilemedi:', e.message);
  }
}
loadMeta();
items = items.filter(it => it.tip === 'mesaj' || (it.dosyaYolu && fs.existsSync(it.dosyaYolu)));
saveMeta();

function pickLanIP() {
  const nets = os.networkInterfaces();
  const skipName = /vethernet|vmware|virtualbox|vbox|wsl|docker|hyper-v|loopback|tunnel|teredo|bluetooth/i;
  const candidates = [];
  for (const name of Object.keys(nets)) {
    if (skipName.test(name)) continue;
    for (const net of nets[name] || []) {
      const fam = typeof net.family === 'string' ? net.family : String(net.family);
      if ((fam === 'IPv4' || fam === '4') && !net.internal) {
        if (net.address.startsWith('169.254.')) continue;
        let score = 0;
        if (net.address.startsWith('192.168.')) score = 3;
        else if (net.address.startsWith('10.')) score = 2;
        else if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(net.address)) score = 1;
        candidates.push({ address: net.address, score, name });
      }
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.length ? candidates[0].address : '127.0.0.1';
}

function detectType(filename, mime) {
  const ext = path.extname(filename || '').toLowerCase();
  if (/^image\//.test(mime || '') || ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.heic', '.bmp', '.avif', '.svg'].includes(ext)) return 'fotograf';
  if (/^video\//.test(mime || '') || ['.mp4', '.mov', '.webm', '.m4v', '.avi', '.mkv'].includes(ext)) return 'video';
  if (/^audio\//.test(mime || '') || ['.mp3', '.wav', '.ogg', '.m4a', '.flac', '.aac', '.opus'].includes(ext)) return 'ses';
  return 'dosya';
}

function guessMime(filename) {
  const ext = path.extname(filename || '').toLowerCase();
  const map = {
    '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.gif': 'image/gif',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.avif': 'image/avif',
    '.mp4': 'video/mp4', '.mov': 'video/quicktime', '.webm': 'video/webm', '.m4v': 'video/x-m4v', '.mkv': 'video/x-matroska',
    '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.flac': 'audio/flac',
    '.pdf': 'application/pdf', '.zip': 'application/zip', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json',
    '.apk': 'application/vnd.android.package-archive'
  };
  return map[ext] || 'application/octet-stream';
}

function safeName(name) {
  return String(name || 'dosya').replace(/[\\/:*?"<>|\r\n]/g, '_').slice(0, 120) || 'dosya';
}

function isAllowedLanOrigin(origin) {
  if (!origin || typeof origin !== 'string') return false;
  return /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/i.test(origin.trim());
}

function isInsideDataDir(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') return false;
  const resolvedBase = path.resolve(DATA_DIR) + path.sep;
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase);
}

const rateBuckets = new Map();
function checkRateLimit(req) {
  const ip = (req.socket && req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > 10000) {
    bucket = { start: now, count: 0 };
    if (rateBuckets.size > 500) rateBuckets.clear();
    rateBuckets.set(ip, bucket);
  }
  bucket.count += 1;
  return bucket.count <= 120;
}

function corsHeaders(extra, origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Velox-Device',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'no-referrer',
    'Cache-Control': 'no-store'
  };
  if (isAllowedLanOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Vary'] = 'Origin';
  }
  return Object.assign(headers, extra || {});
}

function send(res, code, body, headers, origin) {
  res.writeHead(code, corsHeaders(headers, origin));
  res.end(body);
}

function json(res, code, obj, origin) {
  send(res, code, JSON.stringify(obj), { 'Content-Type': 'application/json; charset=utf-8' }, origin);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > limit) {
        reject(new Error('CokBuyuk'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) throw new Error('Boundary yok');
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const parts = [];
  let pos = buf.indexOf(boundary);
  while (pos !== -1) {
    let start = pos + boundary.length;
    if (buf[start] === 0x2d && buf[start + 1] === 0x2d) break;
    if (buf[start] === 0x0d && buf[start + 1] === 0x0a) start += 2;
    else if (buf[start] === 0x0a) start += 1;
    const next = buf.indexOf(boundary, start);
    if (next === -1) break;
    let partEnd = next;
    if (buf[partEnd - 2] === 0x0d && buf[partEnd - 1] === 0x0a) partEnd -= 2;
    else if (buf[partEnd - 1] === 0x0a) partEnd -= 1;
    const part = buf.slice(start, partEnd);
    const headerEnd = part.indexOf('\r\n\r\n');
    const sepLen = headerEnd !== -1 ? 4 : 2;
    const hEnd = headerEnd !== -1 ? headerEnd : part.indexOf('\n\n');
    if (hEnd !== -1) {
      const headerRaw = part.slice(0, hEnd).toString('utf8');
      const body = part.slice(hEnd + sepLen);
      const dispLine = headerRaw.split(/\r?\n/).find(l => /^content-disposition:/i.test(l)) || '';
      const typeLine = headerRaw.split(/\r?\n/).find(l => /^content-type:/i.test(l)) || '';
      const nameMatch = /name="([^"]+)"/i.exec(dispLine);
      const fileMatch = /filename="([^"]*)"/i.exec(dispLine);
      parts.push({
        name: nameMatch ? nameMatch[1] : '',
        filename: fileMatch ? fileMatch[1] : null,
        contentType: typeLine.replace(/^content-type:\s*/i, '').trim(),
        data: body
      });
    }
    pos = next;
  }
  return parts;
}

const sseClients = new Set();
function broadcastEvent(eventName, payload) {
  const msg = `event: ${eventName}\ndata: ${JSON.stringify(payload || {})}\n\n`;
  for (const res of sseClients) {
    try { res.write(msg); } catch { sseClients.delete(res); }
  }
}

function getInfoPayload() {
  const ip = pickLanIP();
  const apkPath = path.join(PUBLIC_DIR, 'VeloxDrop.apk');
  let totalBytes = 0;
  for (const it of items) totalBytes += Number(it.boyut || 0);
  return {
    ok: true,
    app: 'VeloxDrop',
    version: '2.0',
    name: os.hostname(),
    ip,
    port: PORT,
    url: `http://${ip}:${PORT}`,
    udpPort: UDP_PORT,
    count: items.length,
    totalBytes,
    apkReady: fs.existsSync(apkPath)
  };
}

function sanitizeItemForClient(it) {
  return {
    id: it.id,
    tip: it.tip,
    ad: it.ad,
    metin: it.metin || '',
    boyut: it.boyut || 0,
    mime: it.mime || '',
    tarih: it.tarih,
    cihaz: it.cihaz || 'Cihaz'
  };
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin;
  try {
    if (!checkRateLimit(req)) {
      return json(res, 429, { ok: false, error: 'Cok fazla istek. Lutfen biraz bekleyin.' }, origin);
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, corsHeaders(null, origin));
      return res.end();
    }

    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);

    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      const htmlPath = path.join(PUBLIC_DIR, 'index.html');
      if (!fs.existsSync(htmlPath)) return send(res, 404, 'index.html bulunamadi');
      return send(res, 200, fs.readFileSync(htmlPath), { 'Content-Type': 'text/html; charset=utf-8' });
    }

    if (req.method === 'GET' && url.pathname === '/veloxdrop-logo.png') {
      const logoPath = path.join(PUBLIC_DIR, 'veloxdrop-logo.png');
      if (!fs.existsSync(logoPath)) return send(res, 404, 'Logo yok');
      return send(res, 200, fs.readFileSync(logoPath), { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=3600' });
    }

    if (req.method === 'GET' && url.pathname === '/VeloxDrop.apk') {
      const apkPath = path.join(PUBLIC_DIR, 'VeloxDrop.apk');
      if (!fs.existsSync(apkPath)) return send(res, 404, 'VeloxDrop.apk henuz hazir degil');
      const stat = fs.statSync(apkPath);
      res.writeHead(200, corsHeaders({
        'Content-Type': 'application/vnd.android.package-archive',
        'Content-Length': stat.size,
        'Content-Disposition': 'attachment; filename="VeloxDrop.apk"'
      }));
      return fs.createReadStream(apkPath).pipe(res);
    }

    if (req.method === 'GET' && url.pathname === '/manifest.webmanifest') {
      const manifest = {
        name: 'Velox Drop',
        short_name: 'Velox Drop',
        start_url: '/',
        display: 'standalone',
        background_color: '#0B0F1A',
        theme_color: '#0B0F1A',
        icons: [
          { src: '/veloxdrop-logo.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' }
        ]
      };
      return send(res, 200, JSON.stringify(manifest), { 'Content-Type': 'application/manifest+json; charset=utf-8' });
    }

    if (req.method === 'GET' && url.pathname === '/api/info') {
      return json(res, 200, getInfoPayload());
    }

    if (req.method === 'GET' && url.pathname === '/api/liste') {
      return json(res, 200, {
        ok: true,
        items: items.map(sanitizeItemForClient),
        info: getInfoPayload()
      });
    }

    if (req.method === 'GET' && url.pathname === '/api/events') {
      res.writeHead(200, corsHeaders({
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Connection': 'keep-alive',
        'Cache-Control': 'no-cache'
      }));
      res.write(`event: connected\ndata: ${JSON.stringify({ ok: true })}\n\n`);
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    if (req.method === 'POST' && url.pathname === '/api/yukle') {
      const ctype = req.headers['content-type'] || '';
      const deviceHeader = String(req.headers['x-velox-device'] || '').trim().slice(0, 48);
      const buf = await readBody(req, MAX_BODY);

      if (ctype.includes('application/json')) {
        const body = JSON.parse(buf.toString('utf8') || '{}');
        const metin = String(body.metin || '').trim();
        if (!metin) return json(res, 400, { ok: false, error: 'Bos metin' });
        const item = {
          id: crypto.randomUUID(),
          tip: 'mesaj',
          ad: metin.slice(0, 48),
          metin,
          boyut: Buffer.byteLength(metin, 'utf8'),
          mime: 'text/plain',
          tarih: new Date().toISOString(),
          cihaz: String(body.cihaz || deviceHeader || 'Cihaz').slice(0, 48)
        };
        items.push(item);
        saveMeta();
        broadcastEvent('update', { action: 'upload', count: items.length });
        return json(res, 200, { ok: true, added: [sanitizeItemForClient(item)] });
      }

      if (ctype.includes('multipart/form-data')) {
        const parts = parseMultipart(buf, ctype);
        let cihaz = deviceHeader || 'Cihaz';
        let metin = '';
        const added = [];
        for (const p of parts) {
          if (p.name === 'cihaz' && !p.filename) {
            cihaz = p.data.toString('utf8').trim().slice(0, 48) || cihaz;
          } else if (p.name === 'metin' && !p.filename) {
            metin = p.data.toString('utf8').trim();
          }
        }
        if (metin) {
          const item = {
            id: crypto.randomUUID(),
            tip: 'mesaj',
            ad: metin.slice(0, 48),
            metin,
            boyut: Buffer.byteLength(metin, 'utf8'),
            mime: 'text/plain',
            tarih: new Date().toISOString(),
            cihaz
          };
          items.push(item);
          added.push(sanitizeItemForClient(item));
        }
        for (const p of parts) {
          if (!p.filename) continue;
          const origName = safeName(path.basename(p.filename));
          const id = crypto.randomUUID();
          const diskName = `${id.slice(0, 8)}_${origName}`;
          const dosyaYolu = path.join(DATA_DIR, diskName);
          fs.writeFileSync(dosyaYolu, p.data);
          const mime = p.contentType || guessMime(origName);
          const item = {
            id,
            tip: detectType(origName, mime),
            ad: origName,
            dosyaYolu,
            boyut: p.data.length,
            mime,
            tarih: new Date().toISOString(),
            cihaz
          };
          items.push(item);
          added.push(sanitizeItemForClient(item));
        }
        if (!added.length) return json(res, 400, { ok: false, error: 'Dosya veya metin bulunamadi' });
        saveMeta();
        broadcastEvent('update', { action: 'upload', count: items.length });
        return json(res, 200, { ok: true, added });
      }

      return json(res, 415, { ok: false, error: 'Desteklenmeyen icerik turu' });
    }

    if (req.method === 'POST' && url.pathname === '/api/sil') {
      const buf = await readBody(req, 1024 * 1024);
      const body = JSON.parse(buf.toString('utf8') || '{}');
      if (body.all === true) {
        for (const it of items) {
          if (it.dosyaYolu && fs.existsSync(it.dosyaYolu)) {
            try { fs.unlinkSync(it.dosyaYolu); } catch {}
          }
        }
        items = [];
        saveMeta();
        broadcastEvent('update', { action: 'clear', count: 0 });
        return json(res, 200, { ok: true, count: 0 });
      }
      const id = String(body.id || '');
      const idx = items.findIndex(it => it.id === id);
      if (idx === -1) return json(res, 404, { ok: false, error: 'Bulunamadi' });
      const [removed] = items.splice(idx, 1);
      if (removed.dosyaYolu && fs.existsSync(removed.dosyaYolu)) {
        try { fs.unlinkSync(removed.dosyaYolu); } catch {}
      }
      saveMeta();
      broadcastEvent('update', { action: 'delete', id, count: items.length });
      return json(res, 200, { ok: true, count: items.length });
    }

    if (req.method === 'GET' && url.pathname.startsWith('/dosya/')) {
      const id = decodeURIComponent(url.pathname.slice('/dosya/'.length));
      const item = items.find(it => it.id === id);
      if (!item || !item.dosyaYolu || !isInsideDataDir(item.dosyaYolu) || !fs.existsSync(item.dosyaYolu)) {
        return send(res, 404, 'Dosya bulunamadi', null, origin);
      }
      const stat = fs.statSync(item.dosyaYolu);
      const total = stat.size;
      const mime = item.mime || guessMime(item.ad);
      const forceDownload = url.searchParams.get('indir') === '1';
      const disp = forceDownload
        ? `attachment; filename*=UTF-8''${encodeURIComponent(item.ad)}`
        : `inline; filename*=UTF-8''${encodeURIComponent(item.ad)}`;

      const range = req.headers.range;
      if (range && !forceDownload) {
        const m = /^bytes=(\d*)-(\d*)$/.exec(range);
        if (m) {
          const start = m[1] ? parseInt(m[1], 10) : 0;
          const end = m[2] ? Math.min(parseInt(m[2], 10), total - 1) : total - 1;
          if (start >= total || start > end) {
            res.writeHead(416, corsHeaders({ 'Content-Range': `bytes */${total}` }));
            return res.end();
          }
          res.writeHead(206, corsHeaders({
            'Content-Range': `bytes ${start}-${end}/${total}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': end - start + 1,
            'Content-Type': mime,
            'Content-Disposition': disp
          }));
          return fs.createReadStream(item.dosyaYolu, { start, end }).pipe(res);
        }
      }

      res.writeHead(200, corsHeaders({
        'Accept-Ranges': 'bytes',
        'Content-Length': total,
        'Content-Type': mime,
        'Content-Disposition': disp
      }));
      return fs.createReadStream(item.dosyaYolu).pipe(res);
    }

    return send(res, 404, 'Bulunamadi');
  } catch (err) {
    if (err.message === 'CokBuyuk') return json(res, 413, { ok: false, error: 'Dosya cok buyuk (ust sinir 1 GB)' });
    console.error('Sunucu hatasi:', err);
    return json(res, 500, { ok: false, error: err.message });
  }
});

// UDP Otomatik Kesif Beacon (Port 47778)
const udp = dgram.createSocket({ type: 'udp4', reuseAddr: true });
udp.on('error', (err) => {
  console.error('UDP kesif uyarisi:', err.message);
});
udp.on('message', (msg, rinfo) => {
  const txt = msg.toString('utf8');
  if (txt.includes('VELOX_DROP_DISCOVER')) {
    const info = getInfoPayload();
    const payload = Buffer.from(JSON.stringify({
      app: info.app,
      version: info.version,
      name: info.name,
      ip: info.ip,
      port: info.port,
      url: info.url
    }), 'utf8');
    udp.send(payload, 0, payload.length, rinfo.port, rinfo.address, () => {});
  }
});
udp.bind(UDP_PORT, () => {
  try { udp.setBroadcast(true); } catch {}
  setInterval(() => {
    const info = getInfoPayload();
    const payload = Buffer.from(JSON.stringify({
      app: info.app,
      version: info.version,
      name: info.name,
      ip: info.ip,
      port: info.port,
      url: info.url
    }), 'utf8');
    try {
      udp.send(payload, 0, payload.length, UDP_PORT, '255.255.255.255', () => {});
    } catch {}
  }, 2000).unref();
});

server.listen(PORT, '0.0.0.0', () => {
  const info = getInfoPayload();
  console.log('');
  console.log('  Velox Drop v2.0 hazir!');
  console.log(`  PC:       http://localhost:${PORT}`);
  console.log(`  Telefon:  ${info.url}`);
  console.log(`  UDP Oto:  Port ${UDP_PORT}`);
  console.log('');
});
