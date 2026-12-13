'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn, exec, execFile } = require('child_process');
const crypto = require('crypto');
const os = require('os');
const { URL } = require('url');

const HOST = '127.0.0.1';
const PORT = 47890;
const RPC_PORT = 6800;
const RPC_SECRET = crypto.randomBytes(16).toString('hex');

const ROOT_DIR = __dirname;
const DATA_DIR = path.join(ROOT_DIR, 'data');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const SETTINGS_PATH = path.join(DATA_DIR, 'settings.json');
const SESSION_PATH = path.join(DATA_DIR, 'aria2.session');

const DEFAULT_SETTINGS = {
  downloadDir: path.join(os.homedir(), 'Downloads'),
  autoCategory: false,
  smartQueue: true,
  gameMode: false,
  gameModeLimitMB: 25,
  maxSpeedMB: 0,
  lineSpeedMbps: 100,
  maxSplit: 16,
  baseConcurrent: 2,
  maxConcurrentCap: 8,
  autoExtractZip: true,
  autoDeleteArchive: true
};

const CATEGORY_MAP = [
  { name: 'Arsivler', exts: ['.zip', '.rar', '.7z', '.tar', '.gz', '.bz2', '.xz'] },
  { name: 'Videolar', exts: ['.mp4', '.mkv', '.avi', '.mov', '.webm', '.flv', '.m4v'] },
  { name: 'Programlar', exts: ['.exe', '.msi', '.dmg', '.apk', '.iso', '.img', '.deb'] },
  { name: 'Belgeler', exts: ['.pdf', '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.txt', '.csv', '.epub'] },
  { name: 'Gorseller', exts: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.psd'] },
  { name: 'Muzik', exts: ['.mp3', '.flac', '.wav', '.aac', '.ogg', '.m4a'] },
  { name: 'Torrent', exts: ['.torrent'] }
];

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(SESSION_PATH)) {
  fs.writeFileSync(SESSION_PATH, '', 'utf8');
}

function loadSettings() {
  let loaded = {};
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = fs.readFileSync(SETTINGS_PATH, 'utf8');
      loaded = JSON.parse(raw);
    }
  } catch (err) {
    console.error('[Settings] Okuma hatası, varsayılanlar kullanılıyor:', err.message);
  }
  const merged = { ...DEFAULT_SETTINGS, ...loaded };
  if (!merged.downloadDir || typeof merged.downloadDir !== 'string') {
    merged.downloadDir = DEFAULT_SETTINGS.downloadDir;
  }
  fs.mkdirSync(merged.downloadDir, { recursive: true });
  saveSettings(merged);
  return merged;
}

function saveSettings(nextSettings) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(nextSettings, null, 2), 'utf8');
}

let settings = loadSettings();

function findFileRecursive(baseDir, targetName, maxDepth = 4) {
  if (!baseDir || !fs.existsSync(baseDir)) return null;
  const queue = [{ dir: baseDir, depth: 0 }];
  while (queue.length > 0) {
    const { dir, depth } = queue.shift();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isFile() && entry.name.toLowerCase() === targetName.toLowerCase()) {
        return fullPath;
      }
      if (entry.isDirectory() && depth < maxDepth) {
        queue.push({ dir: fullPath, depth: depth + 1 });
      }
    }
  }
  return null;
}

function findInPath(exeName) {
  const pathEnv = process.env.PATH || '';
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  for (const dir of dirs) {
    const candidate = path.join(dir, exeName);
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function getSpeedTargets() {
  const mbps = Math.max(10, Number(settings.lineSpeedMbps) || 100);
  const targetBytesPerSec = (mbps * 1000 * 1000) / 8;
  return {
    mbps,
    targetBytesPerSec,
    lowThreshold: targetBytesPerSec * 0.65
  };
}

function isAllowedOrigin(origin) {
  if (!origin || origin === 'null') return true;
  if (origin === `http://${HOST}:${PORT}` || origin === `http://localhost:${PORT}`) return true;
  if (/^(chrome|edge|moz)-extension:\/\//i.test(origin)) return true;
  return false;
}

function getCorsHeaders(req) {
  const origin = req && req.headers ? req.headers.origin : '';
  const allowOrigin = origin && isAllowedOrigin(origin) ? origin : `http://${HOST}:${PORT}`;
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    'Vary': 'Origin'
  };
}

function isInsideDownloadDir(targetPath) {
  const rootDl = path.resolve(settings.downloadDir);
  const resolved = path.resolve(targetPath);
  if (process.platform === 'win32') {
    const a = resolved.toLowerCase();
    const b = rootDl.toLowerCase();
    return a === b || a.startsWith(b + path.sep);
  }
  return resolved === rootDl || resolved.startsWith(rootDl + path.sep);
}

function findAria2c() {
  const fromPath = findInPath('aria2c.exe');
  if (fromPath) return fromPath;

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const wingetBase = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  const foundWinget = findFileRecursive(wingetBase, 'aria2c.exe', 4);
  if (foundWinget) return foundWinget;

  return 'aria2c';
}

function findYtDlp() {
  const fromPath = findInPath('yt-dlp.exe');
  if (fromPath) return fromPath;

  const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
  const pythonDir = path.join(localAppData, 'Python');
  const foundPython = findFileRecursive(pythonDir, 'yt-dlp.exe', 3);
  if (foundPython) return foundPython;

  const wingetBase = path.join(localAppData, 'Microsoft', 'WinGet', 'Packages');
  return findFileRecursive(wingetBase, 'yt-dlp.exe', 4) || 'yt-dlp';
}

function findFfmpeg() {
  const fromPath = findInPath('ffmpeg.exe');
  if (fromPath) return fromPath;

  const wingetBase = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'Microsoft', 'WinGet', 'Packages');
  return findFileRecursive(wingetBase, 'ffmpeg.exe', 4) || 'ffmpeg';
}

const BINARIES = {
  aria2c: findAria2c(),
  ytDlp: findYtDlp(),
  ffmpeg: findFfmpeg()
};

console.log('[Binaries]', BINARIES);

let aria2Process = null;
let aria2RestartTimer = null;
let shuttingDown = false;
let engineReady = false;

let currentConcurrent = settings.baseConcurrent || 2;
let lowSpeedStreak = 0;

let latestGlobalStat = {
  downloadSpeed: '0',
  uploadSpeed: '0',
  numActive: '0',
  numWaiting: '0',
  numStopped: '0',
  numStoppedTotal: '0'
};
let latestActive = [];
let latestWaiting = [];
let latestStopped = [];
const speedHistory = [];

const ytJobs = new Map();
const ytProcesses = new Map();

let autoExtractSeeded = false;
const processedCompleteGids = new Set();

function getEffectiveSpeedLimitOption() {
  if (settings.gameMode) {
    const limit = Math.max(1, Number(settings.gameModeLimitMB) || 25);
    return `${limit}M`;
  }
  const maxMb = Number(settings.maxSpeedMB) || 0;
  return maxMb > 0 ? `${maxMb}M` : '0';
}

function startAria2() {
  if (shuttingDown) return;
  if (aria2RestartTimer) {
    clearTimeout(aria2RestartTimer);
    aria2RestartTimer = null;
  }

  if (!fs.existsSync(SESSION_PATH)) {
    fs.writeFileSync(SESSION_PATH, '', 'utf8');
  }

  const args = [
    '--enable-rpc=true',
    '--rpc-listen-all=false',
    `--rpc-listen-port=${RPC_PORT}`,
    `--rpc-secret=${RPC_SECRET}`,
    '--rpc-allow-origin-all=true',
    '--split=16',
    '--max-connection-per-server=16',
    '--min-split-size=1M',
    '--disk-cache=128M',
    '--file-allocation=trunc',
    '--continue=true',
    '--auto-file-renaming=true',
    '--allow-overwrite=false',
    '--max-tries=0',
    '--retry-wait=1',
    '--connect-timeout=10',
    '--timeout=15',
    '--lowest-speed-limit=50K',
    '--async-dns=true',
    '--http-accept-gzip=true',
    '--content-disposition-default-utf8=true',
    `--max-concurrent-downloads=${currentConcurrent}`,
    `--max-overall-download-limit=${getEffectiveSpeedLimitOption()}`,
    `--dir=${settings.downloadDir}`,
    '--enable-dht=true',
    '--bt-enable-lpd=true',
    '--enable-peer-exchange=true',
    `--save-session=${SESSION_PATH}`,
    '--save-session-interval=15',
    `--input-file=${SESSION_PATH}`
  ];

  console.log('[aria2c] Başlatılıyor:', BINARIES.aria2c);
  try {
    aria2Process = spawn(BINARIES.aria2c, args, {
      cwd: ROOT_DIR,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe']
    });
  } catch (err) {
    console.error('[aria2c] Başlatma hatası:', err.message);
    engineReady = false;
    scheduleAria2Restart();
    return;
  }

  aria2Process.stdout.on('data', (chunk) => {
    const text = chunk.toString().trim();
    if (text && text.includes('listening on TCP port')) {
      engineReady = true;
    }
  });

  aria2Process.stderr.on('data', (chunk) => {
    const text = chunk.toString().trim();
    if (text) {
      console.error('[aria2c stderr]', text);
    }
  });

  aria2Process.on('error', (err) => {
    console.error('[aria2c] Süreç hatası:', err.message);
    engineReady = false;
  });

  aria2Process.on('exit', (code, signal) => {
    console.warn(`[aria2c] Çıkış yaptı (code=${code}, signal=${signal}).`);
    aria2Process = null;
    engineReady = false;
    if (!shuttingDown) {
      scheduleAria2Restart();
    }
  });
}

function scheduleAria2Restart() {
  if (shuttingDown || aria2RestartTimer) return;
  aria2RestartTimer = setTimeout(() => {
    aria2RestartTimer = null;
    startAria2();
  }, 2000);
}

function aria2Rpc(method, params = []) {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify({
      jsonrpc: '2.0',
      id: crypto.randomUUID(),
      method,
      params: [`token:${RPC_SECRET}`, ...params]
    });

    const req = http.request(
      {
        hostname: HOST,
        port: RPC_PORT,
        path: '/jsonrpc',
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload)
        },
        timeout: 4000
      },
      (res) => {
        const chunks = [];
        res.on('data', (d) => chunks.push(d));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8');
          try {
            const data = JSON.parse(raw);
            if (data.error) {
              const err = new Error(data.error.message || 'aria2 RPC error');
              err.code = data.error.code;
              return reject(err);
            }
            resolve(data.result);
          } catch (e) {
            reject(new Error(`Geçersiz aria2 RPC yanıtı: ${e.message}`));
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('aria2 RPC zaman aşımı'));
    });
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

function sanitizeFilename(name) {
  if (!name || typeof name !== 'string') return '';
  const base = path.basename(name.trim());
  const cleaned = base
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\.+$/, '')
    .trim();
  if (!cleaned || cleaned === '.' || cleaned === '..') return '';
  return cleaned;
}

function extractExtension(filename, rawUrl) {
  if (filename) {
    const ext = path.extname(filename).toLowerCase();
    if (ext) return ext;
  }
  if (rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      const ext = path.extname(parsed.pathname).toLowerCase();
      if (ext) return ext;
    } catch {
      // ignore invalid URL parse here
    }
  }
  return '';
}

function detectCategory(filename, rawUrl, explicitCategory) {
  if (explicitCategory && typeof explicitCategory === 'string' && explicitCategory !== 'auto') {
    const safeCat = sanitizeFilename(explicitCategory);
    if (safeCat) return safeCat;
  }
  const ext = extractExtension(filename, rawUrl);
  if (ext) {
    for (const cat of CATEGORY_MAP) {
      if (cat.exts.includes(ext)) {
        return cat.name;
      }
    }
  }
  return 'Diger';
}

function resolveDownloadTarget({ url, filename, dir, category }) {
  const cleanName = sanitizeFilename(filename);
  const resolvedCategory = detectCategory(cleanName, url, category);
  let baseDir = settings.downloadDir;
  if (dir && typeof dir === 'string' && dir.trim()) {
    baseDir = path.resolve(dir.trim());
  }
  const finalDir = settings.autoCategory || (category && category !== 'auto')
    ? path.join(baseDir, resolvedCategory)
    : baseDir;

  fs.mkdirSync(finalDir, { recursive: true });
  return { finalDir, cleanName, resolvedCategory };
}

function buildAria2Headers({ headers, cookies, referrer, userAgent }) {
  const result = [];
  if (Array.isArray(headers)) {
    for (const h of headers) {
      if (typeof h === 'string' && h.trim()) result.push(h.trim());
    }
  } else if (headers && typeof headers === 'object') {
    for (const [k, v] of Object.entries(headers)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        result.push(`${k}: ${String(v).trim()}`);
      }
    }
  }
  if (cookies && String(cookies).trim()) {
    result.push(`Cookie: ${String(cookies).trim()}`);
  }
  if (referrer && String(referrer).trim()) {
    result.push(`Referer: ${String(referrer).trim()}`);
  }
  if (userAgent && String(userAgent).trim()) {
    result.push(`User-Agent: ${String(userAgent).trim()}`);
  }
  return result;
}

async function enqueueDownload(item) {
  const rawUrls = Array.isArray(item?.urls)
    ? item.urls
    : typeof item?.url === 'string'
      ? item.url.split(/\r?\n/)
      : [];
  const uriList = rawUrls.map((u) => String(u).trim()).filter((u) => /^https?:\/\//i.test(u) || /^magnet:/i.test(u));
  if (uriList.length === 0) {
    throw new Error('Geçerli bir URL gerekli');
  }
  const targetUrl = uriList[0];
  const { finalDir, cleanName, resolvedCategory } = resolveDownloadTarget({ ...item, url: targetUrl });
  const splitVal = Math.max(1, Math.min(16, Number(item.split) || Number(settings.maxSplit) || 16));

  const options = {
    dir: finalDir,
    split: String(splitVal),
    'max-connection-per-server': String(splitVal)
  };
  if (cleanName) {
    options.out = cleanName;
  }
  const headerList = buildAria2Headers(item);
  if (headerList.length > 0) {
    options.header = headerList;
  }

  const gid = await aria2Rpc('aria2.addUri', [uriList, options]);
  return {
    gid,
    url: targetUrl,
    mirrors: uriList.length,
    dir: finalDir,
    filename: cleanName || null,
    category: resolvedCategory
  };
}

const ARCHIVE_EXT_RE = /\.(zip|rar|7z|tar|tgz|gz|bz2|xz)$/i;
let activeExtractions = 0;
let afterCompleteAction = 'none';
let hadActiveBeforeIdle = false;
const zeroSpeedMap = new Map();

function findArchiveTool() {
  const candidates = [
    'C:\\Program Files\\WinRAR\\WinRAR.exe',
    'C:\\Program Files\\WinRAR\\UnRAR.exe',
    'C:\\Program Files\\7-Zip\\7z.exe',
    'C:\\Program Files (x86)\\7-Zip\\7z.exe'
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

function deleteArchiveAndParts(archivePath) {
  const dir = path.dirname(archivePath);
  const name = path.basename(archivePath);
  const partMatch = name.match(/^(.+?)\.part\d+\.rar$/i);
  if (partMatch) {
    const prefix = partMatch[1].toLowerCase();
    for (const entry of fs.readdirSync(dir)) {
      if (entry.toLowerCase().startsWith(prefix + '.part') && entry.toLowerCase().endsWith('.rar')) {
        try { fs.rmSync(path.join(dir, entry), { force: true }); } catch {}
      }
    }
  } else {
    try { fs.rmSync(archivePath, { force: true }); } catch {}
  }
}

function extractArchive(archivePath, deleteAfter = false) {
  return new Promise((resolve, reject) => {
    const resolved = path.resolve(archivePath);
    if (!fs.existsSync(resolved)) {
      return reject(new Error('Arşiv dosyası bulunamadı'));
    }

    let baseName = path.basename(resolved, path.extname(resolved));
    baseName = baseName.replace(/\.part\d+$/i, '').replace(/\.tar$/i, '');
    const destDir = path.join(path.dirname(resolved), baseName);
    fs.mkdirSync(destDir, { recursive: true });

    const tool = findArchiveTool();
    const ext = path.extname(resolved).toLowerCase();

    const finishSuccess = () => {
      try {
        const contents = fs.readdirSync(destDir);
        if (deleteAfter && contents.length > 0) {
          deleteArchiveAndParts(resolved);
        }
      } catch {}
      resolve({ destDir, archivePath: resolved, deletedArchive: Boolean(deleteAfter) });
    };

    if (tool && /WinRAR\.exe$/i.test(tool)) {
      execFile(tool, ['x', '-o+', '-ibck', resolved, destDir + '\\'], { windowsHide: true }, (err, _out, stderr) => {
        if (err) return reject(new Error(stderr ? stderr.trim() : err.message));
        finishSuccess();
      });
      return;
    }

    if (tool && /UnRAR\.exe$/i.test(tool) && ext === '.rar') {
      execFile(tool, ['x', '-o+', '-y', resolved, destDir + '\\'], { windowsHide: true }, (err, _out, stderr) => {
        if (err) return reject(new Error(stderr ? stderr.trim() : err.message));
        finishSuccess();
      });
      return;
    }

    if (tool && /7z\.exe$/i.test(tool)) {
      execFile(tool, ['x', '-y', `-o${destDir}`, resolved], { windowsHide: true }, (err, _out, stderr) => {
        if (err) return reject(new Error(stderr ? stderr.trim() : err.message));
        finishSuccess();
      });
      return;
    }

    if (ext === '.zip') {
      const escapePs = (s) => `'${s.replace(/'/g, "''")}'`;
      const psCmd = `Expand-Archive -LiteralPath ${escapePs(resolved)} -DestinationPath ${escapePs(destDir)} -Force`;
      execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCmd], { windowsHide: true }, (err, _out, stderr) => {
        if (err) return reject(new Error(stderr ? stderr.trim() : err.message));
        finishSuccess();
      });
      return;
    }

    execFile('tar.exe', ['-xf', resolved, '-C', destDir], { windowsHide: true }, (err, _out, stderr) => {
      if (err) return reject(new Error(stderr ? stderr.trim() : err.message));
      finishSuccess();
    });
  });
}

function computeFileSha256(filePath) {
  return new Promise((resolve, reject) => {
    const resolved = path.resolve(filePath);
    if (!fs.existsSync(resolved)) {
      return reject(new Error('Dosya bulunamadı'));
    }
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(resolved);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
    stream.on('error', reject);
  });
}

async function pollEngine() {
  if (shuttingDown) return;
  try {
    const [globalStat, active, waiting, stopped] = await Promise.all([
      aria2Rpc('aria2.getGlobalStat'),
      aria2Rpc('aria2.tellActive'),
      aria2Rpc('aria2.tellWaiting', [0, 100]),
      aria2Rpc('aria2.tellStopped', [0, 100])
    ]);

    engineReady = true;
    latestGlobalStat = globalStat || latestGlobalStat;
    latestActive = Array.isArray(active) ? active : [];
    latestWaiting = Array.isArray(waiting) ? waiting : [];
    latestStopped = Array.isArray(stopped) ? stopped : [];

    const dlSpeed = Number(latestGlobalStat.downloadSpeed || 0);
    const ulSpeed = Number(latestGlobalStat.uploadSpeed || 0);
    const activeCount = Number(latestGlobalStat.numActive || 0);
    const waitingCount = Number(latestGlobalStat.numWaiting || 0);

    speedHistory.push({
      timestamp: Date.now(),
      downloadSpeed: dlSpeed,
      uploadSpeed: ulSpeed
    });
    if (speedHistory.length > 60) {
      speedHistory.splice(0, speedHistory.length - 60);
    }

    if (!autoExtractSeeded) {
      for (const task of latestStopped) {
        if (task && task.gid) processedCompleteGids.add(task.gid);
      }
      autoExtractSeeded = true;
    } else {
      for (const task of latestStopped) {
        if (task && task.status === 'complete' && task.gid && !processedCompleteGids.has(task.gid)) {
          processedCompleteGids.add(task.gid);
          if (settings.autoExtractZip) {
            const firstFile = task.files && task.files[0] && task.files[0].path;
            if (firstFile && ARCHIVE_EXT_RE.test(firstFile) && fs.existsSync(firstFile)) {
              const partCheck = firstFile.match(/\.part(\d+)\.rar$/i);
              if (!partCheck || Number(partCheck[1]) === 1) {
                activeExtractions += 1;
                extractArchive(firstFile, Boolean(settings.autoDeleteArchive))
                  .then((res) => console.log('[AutoExtract] Çıkarıldı:', res.destDir))
                  .catch((err) => console.error('[AutoExtract] Hata:', err.message))
                  .finally(() => { activeExtractions = Math.max(0, activeExtractions - 1); });
              }
            }
          }
        }
      }
    }

    // Akıllı Kuyruk Dengeleyici (Adaptive Queue)
    if (settings.smartQueue && !settings.gameMode) {
      const baseConc = Math.max(1, Number(settings.baseConcurrent) || 2);
      const capConc = Math.max(baseConc, Number(settings.maxConcurrentCap) || 8);
      const { lowThreshold } = getSpeedTargets();

      if (waitingCount > 0 && dlSpeed < lowThreshold) {
        lowSpeedStreak += 1;
        if (lowSpeedStreak >= 2 && currentConcurrent < capConc) {
          currentConcurrent += 1;
          lowSpeedStreak = 0;
          await aria2Rpc('aria2.changeGlobalOption', [{ 'max-concurrent-downloads': String(currentConcurrent) }]);
        }
      } else {
        lowSpeedStreak = 0;
      }

      if ((activeCount + waitingCount) < baseConc && currentConcurrent > baseConc) {
        currentConcurrent = baseConc;
        lowSpeedStreak = 0;
        await aria2Rpc('aria2.changeGlobalOption', [{ 'max-concurrent-downloads': String(currentConcurrent) }]);
      }
    }

    // Drop / Donma Koruyucu (Stall Watchdog)
    const activeGids = new Set();
    for (const t of latestActive) {
      if (!t || !t.gid) continue;
      activeGids.add(t.gid);
      const sp = Number(t.downloadSpeed || 0);
      const done = Number(t.completedLength || 0);
      const total = Number(t.totalLength || 0);
      if (sp === 0 && (total === 0 || done < total)) {
        const streak = (zeroSpeedMap.get(t.gid) || 0) + 1;
        zeroSpeedMap.set(t.gid, streak);
        if (streak === 4) {
          zeroSpeedMap.set(t.gid, 0);
          aria2Rpc('aria2.pause', [t.gid])
            .then(() => setTimeout(() => aria2Rpc('aria2.unpause', [t.gid]).catch(() => {}), 350))
            .catch(() => {});
        }
      } else {
        zeroSpeedMap.set(t.gid, 0);
      }
    }
    for (const k of zeroSpeedMap.keys()) {
      if (!activeGids.has(k)) zeroSpeedMap.delete(k);
    }

    // Bitince PC Kapat / Uyut Kontrolü
    const runningYt = Array.from(ytJobs.values()).some((j) => j.status === 'running');
    if (activeCount > 0 || waitingCount > 0 || runningYt) {
      hadActiveBeforeIdle = true;
    } else if (hadActiveBeforeIdle && activeExtractions === 0 && afterCompleteAction !== 'none') {
      const modeToRun = afterCompleteAction;
      afterCompleteAction = 'none';
      hadActiveBeforeIdle = false;
      if (modeToRun === 'shutdown') {
        exec('shutdown /s /t 15');
      } else if (modeToRun === 'sleep') {
        exec('rundll32.exe powrprof.dll,SetSuspendState 0,1,0');
      }
    }
  } catch {
    engineReady = false;
  }
}

async function scheduleNextPoll() {
  await pollEngine();
  const hasActive = latestActive.length > 0 || Array.from(ytJobs.values()).some((j) => j.status === 'running');
  setTimeout(scheduleNextPoll, hasActive ? 1500 : 4000);
}
setTimeout(scheduleNextPoll, 1200);

function serializeYtJob(job) {
  return {
    id: job.id,
    url: job.url,
    mode: job.mode,
    status: job.status,
    progress: job.progress,
    speed: job.speed,
    eta: job.eta,
    size: job.size,
    title: job.title,
    filename: job.filename,
    filePath: job.filePath,
    dir: job.dir,
    error: job.error,
    createdAt: job.createdAt,
    finishedAt: job.finishedAt || null
  };
}

function startYtDlpJob(url, mode = 'best') {
  const validMode = ['mp4', 'mp3', 'best'].includes(mode) ? mode : 'best';
  const targetDir = settings.autoCategory
    ? path.join(settings.downloadDir, validMode === 'mp3' ? 'Muzik' : 'Videolar')
    : settings.downloadDir;
  fs.mkdirSync(targetDir, { recursive: true });

  const id = crypto.randomUUID();
  const job = {
    id,
    url: url.trim(),
    mode: validMode,
    status: 'running',
    progress: 0,
    speed: '',
    eta: '',
    size: '',
    title: '',
    filename: '',
    filePath: '',
    dir: targetDir,
    error: null,
    createdAt: Date.now(),
    finishedAt: null
  };
  ytJobs.set(id, job);

  const args = [
    '--newline',
    '--no-colors',
    '--progress',
    '-P', targetDir,
    '-o', '%(title).120B [%(id)s].%(ext)s'
  ];

  if (BINARIES.ffmpeg && BINARIES.ffmpeg !== 'ffmpeg') {
    args.push('--ffmpeg-location', path.dirname(BINARIES.ffmpeg));
  }

  if (validMode === 'mp3') {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
  } else if (validMode === 'mp4') {
    args.push('-f', 'bestvideo[ext=mp4]+bestaudio[ext=m4a]/best[ext=mp4]/best', '--merge-output-format', 'mp4');
  } else {
    args.push('-f', 'bestvideo+bestaudio/best');
  }

  args.push(job.url);

  const proc = spawn(BINARIES.ytDlp, args, {
    cwd: targetDir,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe']
  });
  ytProcesses.set(id, proc);

  let stderrBuf = '';
  let stdoutLineBuf = '';

  const parseLine = (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;

    // [download]  45.2% of ~ 120.50MiB at 15.20MiB/s ETA 00:12
    const dlMatch = trimmed.match(/^\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+(?:~\s*)?(\S+)\s+at\s+(\S+)\s+ETA\s+(\S+)/i);
    if (dlMatch) {
      job.progress = Math.min(100, parseFloat(dlMatch[1]));
      job.size = dlMatch[2];
      job.speed = dlMatch[3];
      job.eta = dlMatch[4];
      return;
    }

    const simplePct = trimmed.match(/^\[download\]\s+(\d+(?:\.\d+)?)%/i);
    if (simplePct) {
      job.progress = Math.min(100, parseFloat(simplePct[1]));
    }

    const destMatch = trimmed.match(/^\[(?:download|ExtractAudio)\]\s+Destination:\s+(.+)$/i);
    if (destMatch) {
      const p = destMatch[1].trim();
      job.filePath = p;
      job.filename = path.basename(p);
      job.title = job.filename.replace(/\.[^.]+$/, '');
      return;
    }

    const mergeMatch = trimmed.match(/^\[Merger\]\s+Merging formats into\s+"(.+)"$/i);
    if (mergeMatch) {
      const p = mergeMatch[1].trim();
      job.filePath = p;
      job.filename = path.basename(p);
      job.title = job.filename.replace(/\.[^.]+$/, '');
      return;
    }

    const alreadyMatch = trimmed.match(/^\[download\]\s+(.+)\s+has already been downloaded/i);
    if (alreadyMatch) {
      const p = alreadyMatch[1].trim();
      job.filePath = p;
      job.filename = path.basename(p);
      job.title = job.filename.replace(/\.[^.]+$/, '');
      job.progress = 100;
    }
  };

  proc.stdout.on('data', (chunk) => {
    stdoutLineBuf += chunk.toString('utf8');
    const lines = stdoutLineBuf.split(/\r?\n/);
    stdoutLineBuf = lines.pop() || '';
    for (const line of lines) parseLine(line);
  });

  proc.stderr.on('data', (chunk) => {
    stderrBuf += chunk.toString('utf8');
    if (stderrBuf.length > 4000) stderrBuf = stderrBuf.slice(-4000);
  });

  proc.on('error', (err) => {
    ytProcesses.delete(id);
    job.status = 'error';
    job.error = err.message;
    job.finishedAt = Date.now();
  });

  proc.on('close', (code) => {
    if (stdoutLineBuf) parseLine(stdoutLineBuf);
    ytProcesses.delete(id);
    if (job.status === 'cancelled') {
      job.finishedAt = Date.now();
      return;
    }
    if (code === 0) {
      job.status = 'complete';
      job.progress = 100;
      job.eta = '00:00';
    } else {
      job.status = 'error';
      job.error = stderrBuf.trim().split(/\r?\n/).slice(-3).join(' | ') || `yt-dlp çıkış kodu: ${code}`;
    }
    job.finishedAt = Date.now();
  });

  return serializeYtJob(job);
}

function sendJson(res, statusCode, data, req) {
  const body = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    ...getCorsHeaders(req),
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 10 * 1024 * 1024) {
        reject(new Error('İstek gövdesi çok büyük'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8').trim();
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (e) {
        reject(new Error('Geçersiz JSON gövdesi'));
      }
    });
    req.on('error', reject);
  });
}

function serveStatic(res, reqPath, req) {
  const cors = getCorsHeaders(req);
  let cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  try {
    cleanPath = decodeURIComponent(cleanPath);
  } catch {
    res.writeHead(400, cors);
    return res.end('Bad Request');
  }

  const relative = cleanPath.replace(/^\/+/, '');
  const fullPath = path.resolve(PUBLIC_DIR, relative);
  if (!fullPath.startsWith(path.resolve(PUBLIC_DIR))) {
    res.writeHead(403, cors);
    return res.end('Forbidden');
  }

  fs.stat(fullPath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404, {
        'Content-Type': 'text/plain; charset=utf-8',
        ...cors
      });
      return res.end('Not Found');
    }
    const ext = path.extname(fullPath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Type': contentType,
      ...cors,
      'Cache-Control': 'no-cache'
    });
    fs.createReadStream(fullPath).pipe(res);
  });
}

async function handleAction(body) {
  const { action, gid, newUrl, filePath, ytId } = body || {};
  switch (action) {
    case 'pause':
      if (!gid) throw new Error('gid gerekli');
      await aria2Rpc('aria2.pause', [gid]);
      return { ok: true, action, gid };

    case 'resume':
      if (!gid) throw new Error('gid gerekli');
      await aria2Rpc('aria2.unpause', [gid]);
      return { ok: true, action, gid };

    case 'pauseAll':
      await aria2Rpc('aria2.pauseAll');
      return { ok: true, action };

    case 'resumeAll':
      await aria2Rpc('aria2.unpauseAll');
      return { ok: true, action };

    case 'remove':
    case 'forceRemove': {
      if (!gid) throw new Error('gid gerekli');
      let taskInfo = null;
      try {
        taskInfo = await aria2Rpc('aria2.tellStatus', [gid]);
      } catch {}

      try {
        await aria2Rpc(action === 'forceRemove' ? 'aria2.forceRemove' : 'aria2.remove', [gid]);
      } catch {
        try {
          await aria2Rpc('aria2.removeDownloadResult', [gid]);
        } catch {}
      }

      if (body.deleteFiles !== false && taskInfo && Array.isArray(taskInfo.files)) {
        const rootDl = path.resolve(settings.downloadDir);
        const dirsToCheck = new Set();
        for (const f of taskInfo.files) {
          if (!f || !f.path) continue;
          const resolvedFile = path.resolve(f.path);
          if (!resolvedFile.startsWith(rootDl)) continue;
          try { fs.rmSync(resolvedFile, { force: true }); } catch {}
          try { fs.rmSync(resolvedFile + '.aria2', { force: true }); } catch {}
          const parentDir = path.dirname(resolvedFile);
          if (parentDir !== rootDl && parentDir.startsWith(rootDl + path.sep)) {
            dirsToCheck.add(parentDir);
          }
        }
        // Çoklu dosya veya çıkartılmış alt klasör varsa ve güvenli alt klasörse temizle
        for (const d of dirsToCheck) {
          try {
            if (fs.existsSync(d) && fs.readdirSync(d).length === 0) {
              fs.rmSync(d, { recursive: true, force: true });
            }
          } catch {}
        }
      }
      return { ok: true, action, gid, deletedFromDisk: body.deleteFiles !== false };
    }

    case 'addMirror': {
      if (!gid || !newUrl) throw new Error('gid ve newUrl gerekli');
      await aria2Rpc('aria2.changeUri', [gid, 1, [], [newUrl.trim()]]);
      return { ok: true, action, gid, newUrl: newUrl.trim() };
    }

    case 'setAfterComplete': {
      const mode = body.mode;
      afterCompleteAction = ['none', 'shutdown', 'sleep'].includes(mode) ? mode : 'none';
      if (afterCompleteAction === 'none') {
        exec('shutdown /a', () => {});
      }
      return { ok: true, action, afterCompleteAction };
    }

    case 'purgeStopped':
      await aria2Rpc('aria2.purgeDownloadResult');
      return { ok: true, action };

    case 'updateUrl': {
      if (!gid || !newUrl) throw new Error('gid ve newUrl gerekli');
      try {
        await aria2Rpc('aria2.changeUri', [gid, 1, [], [newUrl]]);
        try {
          await aria2Rpc('aria2.unpause', [gid]);
        } catch {
          // Zaten aktif veya bekliyor olabilir
        }
        return { ok: true, action, gid, newUrl };
      } catch (rpcErr) {
        // Durmuş/hata almış görevde changeUri başarısız olursa mevcut dosya üzerinde continue=true ile yeniden başlat
        const status = await aria2Rpc('aria2.tellStatus', [gid]);
        const existingPath = status && status.files && status.files[0] && status.files[0].path;
        if (!existingPath) throw rpcErr;
        const dir = path.dirname(existingPath);
        const out = path.basename(existingPath);
        const resumedGid = await aria2Rpc('aria2.addUri', [[newUrl], {
          dir,
          out,
          continue: 'true',
          'allow-overwrite': 'false',
          split: String(settings.maxSplit || 16),
          'max-connection-per-server': String(settings.maxSplit || 16)
        }]);
        try {
          await aria2Rpc('aria2.removeDownloadResult', [gid]);
        } catch {
          // ignore
        }
        return { ok: true, action, gid: resumedGid, oldGid: gid, newUrl, resumedFromDisk: true };
      }
    }

    case 'openFolder': {
      const target = filePath ? path.resolve(filePath) : path.resolve(settings.downloadDir);
      if (!isInsideDownloadDir(target)) throw new Error('Klasör erişimi indirme dizini ile sınırlıdır');
      if (fs.existsSync(target) && fs.statSync(target).isFile()) {
        spawn('explorer.exe', [`/select,${target}`], { detached: true, stdio: 'ignore' }).unref();
      } else {
        const dirToOpen = fs.existsSync(target) ? target : path.dirname(target);
        const safeDir = fs.existsSync(dirToOpen) && isInsideDownloadDir(dirToOpen) ? dirToOpen : settings.downloadDir;
        spawn('explorer.exe', [safeDir], { detached: true, stdio: 'ignore' }).unref();
      }
      return { ok: true, action, filePath: target };
    }

    case 'openFile': {
      if (!filePath) throw new Error('filePath gerekli');
      const target = path.resolve(filePath);
      if (!isInsideDownloadDir(target)) throw new Error('Dosya erişimi indirme dizini ile sınırlıdır');
      if (!fs.existsSync(target)) throw new Error('Dosya bulunamadı');
      spawn('cmd.exe', ['/c', 'start', '', target], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
      return { ok: true, action, filePath: target };
    }

    case 'extractZip': {
      if (!filePath) throw new Error('filePath gerekli');
      const target = path.resolve(filePath);
      if (!isInsideDownloadDir(target)) throw new Error('Arşiv erişimi indirme dizini ile sınırlıdır');
      const result = await extractArchive(target, Boolean(body.deleteArchive ?? settings.autoDeleteArchive));
      return { ok: true, action, ...result };
    }

    case 'hash': {
      if (!filePath) throw new Error('filePath gerekli');
      const target = path.resolve(filePath);
      if (!isInsideDownloadDir(target)) throw new Error('Dosya erişimi indirme dizini ile sınırlıdır');
      const sha256 = await computeFileSha256(target);
      return { ok: true, action, filePath: target, sha256 };
    }

    case 'cancelYt': {
      if (!ytId) throw new Error('ytId gerekli');
      const job = ytJobs.get(ytId);
      const proc = ytProcesses.get(ytId);
      if (!job) throw new Error('Video indirme işi bulunamadı');
      job.status = 'cancelled';
      job.error = 'Kullanıcı tarafından iptal edildi';
      if (proc && !proc.killed) {
        if (process.platform === 'win32' && proc.pid) {
          exec(`taskkill /PID ${proc.pid} /T /F`, () => {});
        } else {
          proc.kill('SIGTERM');
        }
      }
      return { ok: true, action, ytId };
    }

    default:
      throw new Error(`Bilinmeyen işlem: ${action}`);
  }
}

const server = http.createServer(async (req, res) => {
  if (req.headers.origin && !isAllowedOrigin(req.headers.origin)) {
    if (req.method === 'OPTIONS') {
      res.writeHead(403);
      return res.end();
    }
    if (req.method === 'POST') {
      return sendJson(res, 403, { ok: false, error: 'Yetkisiz kaynak (CORS)' }, req);
    }
  }

  if (req.method === 'OPTIONS') {
    res.writeHead(204, getCorsHeaders(req));
    return res.end();
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(req.url, `http://${HOST}:${PORT}`);
  } catch {
    return sendJson(res, 400, { ok: false, error: 'Geçersiz URL' }, req);
  }

  const pathname = parsedUrl.pathname;

  try {
    if (req.method === 'GET' && pathname === '/api/ping') {
      return sendJson(res, 200, {
        ok: true,
        engineReady,
        activeCount: Number(latestGlobalStat.numActive || 0),
        waitingCount: Number(latestGlobalStat.numWaiting || 0),
        downloadSpeed: Number(latestGlobalStat.downloadSpeed || 0),
        uploadSpeed: Number(latestGlobalStat.uploadSpeed || 0),
        gameMode: Boolean(settings.gameMode),
        smartQueue: Boolean(settings.smartQueue),
        currentConcurrent
      }, req);
    }

    if (req.method === 'GET' && pathname === '/api/status') {
      const dlSpeed = Number(latestGlobalStat.downloadSpeed || 0);
      const targets = getSpeedTargets();
      const utilizationPct = Math.min(100, Number(((dlSpeed / targets.targetBytesPerSec) * 100).toFixed(1)));
      const ytList = Array.from(ytJobs.values())
        .map(serializeYtJob)
        .sort((a, b) => b.createdAt - a.createdAt);

      return sendJson(res, 200, {
        ok: true,
        engineReady,
        globalStat: latestGlobalStat,
        active: latestActive,
        waiting: latestWaiting,
        stopped: latestStopped,
        ytJobs: ytList,
        settings,
        afterCompleteAction,
        activeExtractions,
        extensionPath: path.resolve(ROOT_DIR, '..', '..', 'extensions', 'velox-assistant'),
        adaptive: {
          currentConcurrent,
          targetMbps: targets.mbps,
          utilizationPct
        },
        speedHistory
      }, req);
    }

    if (req.method === 'POST' && pathname === '/api/download') {
      const body = await readJsonBody(req);
      const result = await enqueueDownload(body);
      pollEngine();
      return sendJson(res, 200, { ok: true, ...result }, req);
    }

    if (req.method === 'POST' && pathname === '/api/batch') {
      const body = await readJsonBody(req);
      const items = Array.isArray(body.items) ? body.items : [];
      const results = [];
      const errors = [];
      for (const item of items) {
        try {
          const resItem = await enqueueDownload(item);
          results.push(resItem);
        } catch (err) {
          errors.push({ url: item && item.url, error: err.message });
        }
      }
      pollEngine();
      return sendJson(res, 200, {
        ok: true,
        added: results.length,
        failed: errors.length,
        results,
        errors
      }, req);
    }

    if (req.method === 'POST' && pathname === '/api/video') {
      const body = await readJsonBody(req);
      if (!body.url || typeof body.url !== 'string') {
        return sendJson(res, 400, { ok: false, error: 'Video URL gerekli' }, req);
      }
      const job = startYtDlpJob(body.url, body.mode || 'best');
      return sendJson(res, 200, { ok: true, job }, req);
    }

    if (req.method === 'POST' && pathname === '/api/open-app') {
      const edgePaths = [
        path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft', 'Edge', 'Application', 'msedge.exe')
      ];
      const edgeBin = edgePaths.find((p) => fs.existsSync(p));
      const appDataShell = path.join(process.env.LOCALAPPDATA || os.tmpdir(), 'GigaLoadPro', 'AppShell');
      fs.mkdirSync(appDataShell, { recursive: true });
      if (edgeBin) {
        const child = spawn(edgeBin, [
          `--app=http://${HOST}:${PORT}`,
          `--user-data-dir=${appDataShell}`,
          '--window-size=1280,820'
        ], { detached: true, stdio: 'ignore', windowsHide: false });
        child.unref();
        return sendJson(res, 200, { ok: true, mode: 'app' }, req);
      }
      return sendJson(res, 500, { ok: false, error: 'Uygulama kabuğu (Edge WebView) bulunamadı' }, req);
    }

    if (req.method === 'POST' && pathname === '/api/action') {
      const body = await readJsonBody(req);
      const result = await handleAction(body);
      pollEngine();
      return sendJson(res, 200, result, req);
    }

    if (req.method === 'POST' && pathname === '/api/settings') {
      const body = await readJsonBody(req);
      const updated = { ...settings };

      if (typeof body.downloadDir === 'string' && body.downloadDir.trim()) {
        updated.downloadDir = path.resolve(body.downloadDir.trim());
      }
      if (typeof body.autoCategory === 'boolean') updated.autoCategory = body.autoCategory;
      if (typeof body.smartQueue === 'boolean') updated.smartQueue = body.smartQueue;
      if (typeof body.gameMode === 'boolean') updated.gameMode = body.gameMode;
      if (body.gameModeLimitMB !== undefined) updated.gameModeLimitMB = Math.max(1, Number(body.gameModeLimitMB) || 25);
      if (body.maxSpeedMB !== undefined) updated.maxSpeedMB = Math.max(0, Number(body.maxSpeedMB) || 0);
      if (body.lineSpeedMbps !== undefined) updated.lineSpeedMbps = Math.max(0, Math.min(10000, Number(body.lineSpeedMbps) || 0));
      if (body.maxSplit !== undefined) updated.maxSplit = Math.max(1, Math.min(16, Number(body.maxSplit) || 16));
      if (body.baseConcurrent !== undefined) updated.baseConcurrent = Math.max(1, Math.min(16, Number(body.baseConcurrent) || 2));
      if (body.maxConcurrentCap !== undefined) updated.maxConcurrentCap = Math.max(updated.baseConcurrent, Math.min(16, Number(body.maxConcurrentCap) || 8));
      if (typeof body.autoExtractZip === 'boolean') updated.autoExtractZip = body.autoExtractZip;
      if (typeof body.autoDeleteArchive === 'boolean') updated.autoDeleteArchive = body.autoDeleteArchive;

      fs.mkdirSync(updated.downloadDir, { recursive: true });
      settings = updated;
      saveSettings(settings);

      if (!settings.smartQueue || settings.gameMode) {
        currentConcurrent = settings.baseConcurrent;
      } else {
        currentConcurrent = Math.max(settings.baseConcurrent, Math.min(settings.maxConcurrentCap, currentConcurrent));
      }

      if (engineReady) {
        await aria2Rpc('aria2.changeGlobalOption', [{
          'max-overall-download-limit': getEffectiveSpeedLimitOption(),
          'max-concurrent-downloads': String(currentConcurrent),
          dir: settings.downloadDir
        }]);
      }

      return sendJson(res, 200, { ok: true, settings }, req);
    }

    if (req.method === 'GET') {
      return serveStatic(res, pathname, req);
    }

    return sendJson(res, 404, { ok: false, error: 'Uç nokta bulunamadı' }, req);
  } catch (err) {
    console.error(`[API Error] ${req.method} ${pathname}:`, err.message);
    return sendJson(res, 500, { ok: false, error: err.message }, req);
  }
});

function cleanup() {
  shuttingDown = true;
  if (aria2RestartTimer) clearTimeout(aria2RestartTimer);
  if (aria2Process && !aria2Process.killed) {
    try {
      aria2Process.kill();
    } catch {
      // ignore
    }
  }
  for (const proc of ytProcesses.values()) {
    try {
      proc.kill();
    } catch {
      // ignore
    }
  }
}

process.on('SIGINT', () => {
  cleanup();
  process.exit(0);
});
process.on('SIGTERM', () => {
  cleanup();
  process.exit(0);
});

startAria2();
setTimeout(pollEngine, 700);

server.listen(PORT, HOST, () => {
  console.log(`GigaLoad Pro sunucusu http://${HOST}:${PORT} üzerinde hazır.`);
});
