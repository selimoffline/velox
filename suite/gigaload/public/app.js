(() => {
  'use strict';

  const API_BASE = (() => {
    if (location.protocol === 'file:') return 'http://127.0.0.1:47890';
    if (location.port && location.port !== '47890') return 'http://127.0.0.1:47890';
    return '';
  })();

  const HISTORY_LEN = 60;
  const DEFAULT_EXT_PATH = 'VeloxSuite\\extensions\\velox-assistant';

  const TAB_TITLES = {
    all: 'Tüm İndirmeler',
    active: 'Aktif İndirmeler',
    waiting: 'Sırada Bekleyenler',
    completed: 'Tamamlananlar',
    media: 'Video / Medya İndirmeleri',
    settings: 'Motor ve İndirme Ayarları',
  };

  const STATUS_LABELS = {
    active: 'İndiriliyor',
    waiting: 'Sırada',
    paused: 'Duraklatıldı',
    complete: 'Tamamlandı',
    error: 'Hata',
    removed: 'Kaldırıldı',
  };

  const CATEGORY_LABELS = {
    auto: 'Otomatik',
    video: 'Video',
    game: 'Oyun',
    software: 'Yazılım',
    archive: 'Arşiv',
    document: 'Belge',
    other: 'Genel',
  };

  const state = {
    activeTab: 'all',
    searchQuery: '',
    connected: false,
    downloads: [],
    ytJobs: [],
    settings: {
      downloadDir: '',
      autoCategorize: true,
      smartQueue: true,
      gameMode: false,
      gameModeLimitMB: 12,
      globalSpeedLimitMB: 0,
      lineSpeedMbps: 100,
      splitCount: 16,
      autoExtractZip: true,
      autoDeleteArchive: true,
    },
    extensionPath: DEFAULT_EXT_PATH,
    parallelChannels: 0,
    totalSpeedBytes: 0,
    smoothSpeedMB: 0,
    peakSpeedMB: 0,
    speedHistory: new Array(HISTORY_LEN).fill(0),
    settingsDirty: false,
    settingsHydrated: false,
    busyActions: new Set(),
    pollTimer: null,
  };

  const els = {};

  function cacheElements() {
    els.cursorGlow = document.getElementById('cursorGlow');
    els.dockNav = document.getElementById('dockNav');
    els.badgeAll = document.getElementById('badgeAll');
    els.badgeActive = document.getElementById('badgeActive');
    els.badgeWaiting = document.getElementById('badgeWaiting');
    els.badgeCompleted = document.getElementById('badgeCompleted');
    els.badgeMedia = document.getElementById('badgeMedia');
    els.engineStatusDot = document.getElementById('engineStatusDot');
    els.engineStatusText = document.getElementById('engineStatusText');
    els.queueModeLabel = document.getElementById('queueModeLabel');
    els.parallelChannelsLabel = document.getElementById('parallelChannelsLabel');
    els.btnOpenChromeGuide = document.getElementById('btnOpenChromeGuide');

    els.speedMB = document.getElementById('speedMB');
    els.speedMbps = document.getElementById('speedMbps');
    els.fiberPercent = document.getElementById('fiberPercent');
    els.fiberFill = document.getElementById('fiberFill');
    els.fiberSubtext = document.getElementById('fiberSubtext');
    els.peakSpeedLabel = document.getElementById('peakSpeedLabel');
    els.speedChart = document.getElementById('speedChart');

    els.btnNewDownload = document.getElementById('btnNewDownload');
    els.btnBatchLinks = document.getElementById('btnBatchLinks');
    els.btnVideoDownload = document.getElementById('btnVideoDownload');
    els.btnGameMode = document.getElementById('btnGameMode');
    els.gameModeSub = document.getElementById('gameModeSub');
    els.btnPauseAll = document.getElementById('btnPauseAll');
    els.btnResumeAll = document.getElementById('btnResumeAll');

    els.viewToolbar = document.getElementById('viewToolbar');
    els.viewHeading = document.getElementById('viewHeading');
    els.viewCount = document.getElementById('viewCount');
    els.searchBoxWrap = document.getElementById('searchBoxWrap');
    els.searchInput = document.getElementById('searchInput');
    els.btnPurgeCompleted = document.getElementById('btnPurgeCompleted');

    els.downloadsStage = document.getElementById('downloadsStage');
    els.downloadList = document.getElementById('downloadList');
    els.emptyState = document.getElementById('emptyState');
    els.emptyTitle = document.getElementById('emptyTitle');
    els.emptyDesc = document.getElementById('emptyDesc');
    els.btnEmptyAdd = document.getElementById('btnEmptyAdd');

    els.settingsStage = document.getElementById('settingsStage');
    els.settingsForm = document.getElementById('settingsForm');
    els.setDownloadDir = document.getElementById('setDownloadDir');
    els.setAutoCategorize = document.getElementById('setAutoCategorize');
    els.setAutoExtractZip = document.getElementById('setAutoExtractZip');
    els.setAutoDeleteArchive = document.getElementById('setAutoDeleteArchive');
    els.afterCompleteSelect = document.getElementById('afterCompleteSelect');
    els.setSmartQueue = document.getElementById('setSmartQueue');
    els.setGameModeLimit = document.getElementById('setGameModeLimit');
    els.setGlobalLimit = document.getElementById('setGlobalLimit');
    els.setLineSpeedMbps = document.getElementById('setLineSpeedMbps');
    els.setSplitCount = document.getElementById('setSplitCount');
    els.splitSelector = document.getElementById('splitSelector');
    els.settingsDirtyNote = document.getElementById('settingsDirtyNote');

    els.modalBackdrop = document.getElementById('modalBackdrop');
    els.modalTitle = document.getElementById('modalTitle');
    els.modalBody = document.getElementById('modalBody');
    els.btnCloseModal = document.getElementById('btnCloseModal');
    els.toastContainer = document.getElementById('toastContainer');
  }

  /* Yardımcı Biçimlendirme Fonksiyonları */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatBytes(bytes) {
    const val = Number(bytes) || 0;
    if (val <= 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const idx = Math.min(units.length - 1, Math.floor(Math.log(val) / Math.log(1024)));
    const num = val / Math.pow(1024, idx);
    return `${num >= 100 ? num.toFixed(0) : num >= 10 ? num.toFixed(1) : num.toFixed(2)} ${units[idx]}`;
  }

  function formatSpeedPair(bytesPerSec) {
    const b = Math.max(0, Number(bytesPerSec) || 0);
    const mbs = b / (1024 * 1024);
    const mbps = (b * 8) / 1_000_000;
    return {
      mbs,
      mbps,
      text: `${mbs.toFixed(1)} MB/sn · ${mbps.toFixed(1)} Mbps`,
    };
  }

  function formatEta(seconds) {
    const sec = Math.floor(Number(seconds) || 0);
    if (!Number.isFinite(sec) || sec <= 0) return '—';
    if (sec < 60) return `${sec} sn`;
    const min = Math.floor(sec / 60);
    const remSec = sec % 60;
    if (min < 60) return `${min} dk ${String(remSec).padStart(2, '0')} sn`;
    const hr = Math.floor(min / 60);
    const remMin = min % 60;
    return `${hr} sa ${remMin} dk`;
  }

  function extractHost(url) {
    if (!url) return '';
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function extractFilename(item) {
    if (item.filename) return item.filename;
    if (item.name) return item.name;
    if (item.title) return item.title;
    const firstFile = Array.isArray(item.files) && item.files[0];
    if (firstFile && firstFile.path) {
      const parts = firstFile.path.split(/[\\/]/);
      const last = parts[parts.length - 1];
      if (last) return last;
    }
    const rawUrl = item.url || (firstFile && Array.isArray(firstFile.uris) && firstFile.uris[0]?.uri) || '';
    if (rawUrl) {
      try {
        const clean = decodeURIComponent(new URL(rawUrl).pathname.split('/').filter(Boolean).pop() || '');
        if (clean) return clean;
      } catch {
        // yoksay
      }
    }
    return 'İsimsiz Dosya';
  }

  function inferCategoryLabel(cat, filename) {
    if (cat && CATEGORY_LABELS[cat]) return CATEGORY_LABELS[cat];
    if (cat && typeof cat === 'string') return cat;
    const ext = (filename.split('.').pop() || '').toLowerCase();
    if (['mp4', 'mkv', 'webm', 'mov', 'mp3', 'flac', 'wav'].includes(ext)) return 'Video / Ses';
    if (['zip', 'rar', '7z', 'tar', 'gz'].includes(ext)) return 'Arşiv';
    if (['exe', 'msi', 'iso', 'apk', 'dmg'].includes(ext)) return 'Yazılım';
    if (['pdf', 'docx', 'xlsx', 'pptx', 'txt'].includes(ext)) return 'Belge';
    return 'Genel';
  }

  function showToast(message, type = 'info') {
    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
      <span class="toast-dot"></span>
      <span>${escapeHtml(message)}</span>
    `;
    els.toastContainer.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(8px)';
      toast.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
      setTimeout(() => toast.remove(), 220);
    }, 3400);
  }

  async function copyToClipboard(text, successMsg) {
    try {
      await navigator.clipboard.writeText(text);
      showToast(successMsg || 'Panoya kopyalandı', 'success');
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      showToast(successMsg || 'Panoya kopyalandı', 'success');
    }
  }

  /* API İstek Katmanı */
  async function apiRequest(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    });
    const text = await res.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { message: text };
      }
    }
    if (!res.ok) {
      const err = new Error(data.error || data.message || `Sunucu yanıtı: ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function postWithFallback(paths, body) {
    let lastError = null;
    for (const p of paths) {
      try {
        return await apiRequest(p, {
          method: 'POST',
          body: JSON.stringify(body),
        });
      } catch (err) {
        lastError = err;
        if (err.status !== 404 && err.status !== 405) {
          throw err;
        }
      }
    }
    throw lastError || new Error('İşlem gönderilemedi');
  }

  /* Veri Normalizasyonu */
  function normalizeDownload(item, fallbackStatus) {
    const firstFile = Array.isArray(item.files) && item.files[0];
    const url = item.url || (firstFile && Array.isArray(firstFile.uris) && firstFile.uris[0]?.uri) || '';
    const filename = extractFilename({ ...item, url });
    const totalBytes = Number(item.totalLength ?? item.totalBytes ?? item.size ?? 0);
    const doneBytes = Number(item.completedLength ?? item.completedBytes ?? item.downloaded ?? 0);
    const speedBytes = Number(item.downloadSpeed ?? item.speed ?? 0);
    const status = String(item.status || fallbackStatus || 'waiting').toLowerCase();
    const progress = totalBytes > 0
      ? Math.min(100, (doneBytes / totalBytes) * 100)
      : Number(item.progress ?? (status === 'complete' ? 100 : 0));

    let etaSec = Number(item.eta ?? 0);
    if (!etaSec && status === 'active' && speedBytes > 0 && totalBytes > doneBytes) {
      etaSec = (totalBytes - doneBytes) / speedBytes;
    }

    return {
      kind: 'file',
      id: String(item.gid || item.id || filename),
      gid: String(item.gid || item.id || ''),
      filename,
      url,
      host: extractHost(url),
      category: inferCategoryLabel(item.category, filename),
      status,
      totalBytes,
      doneBytes,
      speedBytes,
      progress,
      etaSec,
      splits: Number(item.connections ?? item.splits ?? item.split ?? state.settings.splitCount ?? 16),
      filePath: item.filePath || (firstFile && firstFile.path) || '',
      errorMessage: item.errorMessage || item.error || '',
    };
  }

  function normalizeYtJob(job) {
    const url = job.url || '';
    const filename = job.title || job.filename || extractHost(url) || 'Video İndirmesi';
    const rawStatus = String(job.status || 'active').toLowerCase();
    const status = rawStatus === 'running' || rawStatus === 'downloading' ? 'active'
      : rawStatus === 'done' || rawStatus === 'finished' ? 'complete'
        : rawStatus;

    return {
      kind: 'media',
      id: String(job.id || job.jobId || url),
      jobId: String(job.id || job.jobId || ''),
      filename,
      url,
      host: extractHost(url) || 'Medya',
      mode: String(job.mode || job.format || 'mp4').toLowerCase().includes('mp3') ? 'MP3' : 'MP4',
      status,
      progress: Math.min(100, Math.max(0, Number(job.progress ?? (status === 'complete' ? 100 : 0)))),
      speedText: job.speedText || (job.speed ? (typeof job.speed === 'number' ? formatSpeedPair(job.speed).text : String(job.speed)) : '—'),
      etaText: job.etaText || (typeof job.eta === 'number' ? formatEta(job.eta) : (job.eta || '—')),
      errorMessage: job.error || job.errorMessage || '',
      filePath: job.filePath || job.outputPath || '',
    };
  }

  function applyStatusPayload(data) {
    const isConnected = data.connected !== undefined
      ? Boolean(data.connected)
      : (data.engineReady !== undefined ? Boolean(data.engineReady) : (data.aria2Connected !== undefined ? Boolean(data.aria2Connected) : true));
    state.connected = isConnected;

    let downloads = [];
    if (Array.isArray(data.downloads)) {
      downloads = data.downloads.map((d) => normalizeDownload(d));
    } else {
      const act = Array.isArray(data.active) ? data.active.map((d) => normalizeDownload(d, 'active')) : [];
      const wait = Array.isArray(data.waiting) ? data.waiting.map((d) => normalizeDownload(d, d.status || 'waiting')) : [];
      const stop = Array.isArray(data.stopped) ? data.stopped.map((d) => normalizeDownload(d, d.status || 'complete')) : [];
      downloads = [...act, ...wait, ...stop];
    }
    state.downloads = downloads;

    const ytRaw = Array.isArray(data.ytJobs) ? data.ytJobs : (Array.isArray(data.videoJobs) ? data.videoJobs : []);
    state.ytJobs = ytRaw.map(normalizeYtJob);

    if (data.settings && typeof data.settings === 'object') {
      const s = data.settings;
      state.settings = {
        downloadDir: s.downloadDir ?? s.dir ?? state.settings.downloadDir,
        autoCategorize: Boolean(s.autoCategorize ?? s.categorize ?? state.settings.autoCategorize),
        smartQueue: Boolean(s.smartQueue ?? s.smartQueueEnabled ?? state.settings.smartQueue),
        gameMode: Boolean(s.gameMode ?? s.gamingMode ?? state.settings.gameMode),
        gameModeLimitMB: Number(s.gameModeLimitMB ?? s.gameSpeedLimitMB ?? state.settings.gameModeLimitMB ?? 12),
        globalSpeedLimitMB: Number(s.globalSpeedLimitMB ?? s.maxDownloadLimitMB ?? s.speedLimitMB ?? state.settings.globalSpeedLimitMB ?? 0),
        lineSpeedMbps: Number(s.lineSpeedMbps ?? state.settings.lineSpeedMbps ?? 100),
        splitCount: Number(s.splitCount ?? s.splits ?? s.connections ?? state.settings.splitCount ?? 16),
        autoExtractZip: Boolean(s.autoExtractZip ?? s.autoUnzip ?? state.settings.autoExtractZip),
        autoDeleteArchive: Boolean(s.autoDeleteArchive ?? state.settings.autoDeleteArchive),
      };
    }

    if (data.extensionPath || data.chromeExtensionPath || data.paths?.chromeExtension) {
      state.extensionPath = data.extensionPath || data.chromeExtensionPath || data.paths.chromeExtension;
    }

    const activeCount = downloads.filter((d) => d.status === 'active').length;
    state.parallelChannels = Number(data.parallelChannels ?? data.activeChannels ?? data.queueInfo?.activeChannels ?? activeCount);

    if (els.afterCompleteSelect && data.afterCompleteAction) {
      els.afterCompleteSelect.value = data.afterCompleteAction;
    }
    const globalSpeed = Number(
      data.globalStat?.downloadSpeed
      ?? data.stats?.downloadSpeed
      ?? data.downloadSpeed
      ?? downloads.reduce((acc, d) => acc + (d.status === 'active' ? d.speedBytes : 0), 0)
    );
    state.totalSpeedBytes = Math.max(0, globalSpeed);

    const currentMB = state.totalSpeedBytes / (1024 * 1024);
    state.speedHistory.push(currentMB);
    if (state.speedHistory.length > HISTORY_LEN) {
      state.speedHistory.shift();
    }
    if (currentMB > state.peakSpeedMB) {
      state.peakSpeedMB = currentMB;
    }
  }

  /* Canlı Polling */
  async function fetchStatus() {
    try {
      const data = await apiRequest('/api/status');
      applyStatusPayload(data);
    } catch {
      state.connected = false;
      state.totalSpeedBytes = 0;
      state.speedHistory.push(0);
      if (state.speedHistory.length > HISTORY_LEN) {
        state.speedHistory.shift();
      }
    }
    window.dispatchEvent(new Event('gigaload:speed-update'));
    renderAll();
  }

  /* Ekran Güncelleme */
  function renderAll() {
    renderDockAndTelemetry();
    renderSettingsIfNeeded();
    renderMainView();
  }

  function renderDockAndTelemetry() {
    const allCount = state.downloads.length + state.ytJobs.length;
    const activeCount = state.downloads.filter((d) => d.status === 'active').length
      + state.ytJobs.filter((j) => j.status === 'active').length;
    const waitingCount = state.downloads.filter((d) => d.status === 'waiting' || d.status === 'paused').length;
    const completedCount = state.downloads.filter((d) => d.status === 'complete' || d.status === 'error').length;
    const mediaCount = state.ytJobs.length;

    els.badgeAll.textContent = allCount;
    els.badgeActive.textContent = activeCount;
    els.badgeWaiting.textContent = waitingCount;
    els.badgeCompleted.textContent = completedCount;
    els.badgeMedia.textContent = mediaCount;

    els.engineStatusDot.className = `status-indicator ${state.connected ? 'online' : 'offline'}`;
    els.engineStatusText.textContent = state.connected ? 'Motor Aktif' : 'Bağlantı Yok';
    els.queueModeLabel.textContent = state.settings.smartQueue ? 'Aktif' : 'Kapalı';
    els.parallelChannelsLabel.textContent = String(state.parallelChannels);

    // Oyun modu görünümü
    const gm = Boolean(state.settings.gameMode);
    document.body.classList.toggle('game-mode-active', gm);
    els.btnGameMode.classList.toggle('active', gm);
    els.btnGameMode.setAttribute('aria-pressed', String(gm));
    els.gameModeSub.textContent = gm
      ? `Açık · ${state.settings.gameModeLimitMB} MB/sn (Düşük Gecikme)`
      : 'Kapalı · Tam Hız';

    // Hız göstergesi
    const { mbs, mbps } = formatSpeedPair(state.totalSpeedBytes);
    const refMbps = Math.max(Number(state.settings.lineSpeedMbps) || 0, Math.ceil(state.peakSpeedMB * 8) || 100);
    const refMBs = (refMbps * 1000 * 1000) / (8 * 1024 * 1024);
    const pct = Math.min(100, (mbps / refMbps) * 100);
    els.speedMB.textContent = mbs.toFixed(1);
    els.speedMbps.textContent = `${mbps.toFixed(1)} Mbps`;
    els.fiberPercent.textContent = `%${pct.toFixed(1)}`;
    els.fiberFill.style.width = `${pct.toFixed(1)}%`;
    if (els.fiberSubtext) {
      els.fiberSubtext.textContent = state.settings.lineSpeedMbps > 0
        ? `Referans: ${refMBs.toFixed(1)} MB/sn (${refMbps} Mbps)`
        : 'Otomatik Ölçek';
    }
    els.peakSpeedLabel.textContent = `Zirve: ${state.peakSpeedMB.toFixed(1)} MB/sn`;
  }

  function renderSettingsIfNeeded() {
    const activeEl = document.activeElement;
    const isEditingSettings = activeEl && els.settingsForm.contains(activeEl);
    if (state.settingsDirty || isEditingSettings) {
      els.settingsDirtyNote.classList.toggle('hidden', !state.settingsDirty);
      return;
    }
    if (!state.connected && state.settingsHydrated) return;

    els.setDownloadDir.value = state.settings.downloadDir || '';
    els.setAutoCategorize.checked = Boolean(state.settings.autoCategorize);
    els.setAutoExtractZip.checked = Boolean(state.settings.autoExtractZip);
    if (els.setAutoDeleteArchive) {
      els.setAutoDeleteArchive.checked = Boolean(state.settings.autoDeleteArchive);
    }
    els.setSmartQueue.checked = Boolean(state.settings.smartQueue);
    els.setGameModeLimit.value = state.settings.gameModeLimitMB;
    els.setGlobalLimit.value = state.settings.globalSpeedLimitMB;
    if (els.setLineSpeedMbps) els.setLineSpeedMbps.value = state.settings.lineSpeedMbps ?? 100;
    setSplitUI(state.settings.splitCount);
    els.settingsDirtyNote.classList.add('hidden');
    if (state.connected) state.settingsHydrated = true;
  }

  function setSplitUI(splits) {
    const valid = [8, 16, 32].includes(Number(splits)) ? Number(splits) : 16;
    els.setSplitCount.value = String(valid);
    els.splitSelector.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.splits) === valid);
    });
  }

  function getFilteredItems() {
    const q = state.searchQuery.trim().toLowerCase();
    const matchSearch = (item) => !q || item.filename.toLowerCase().includes(q) || (item.host && item.host.toLowerCase().includes(q));

    if (state.activeTab === 'media') {
      return state.ytJobs.filter(matchSearch);
    }
    if (state.activeTab === 'active') {
      return [
        ...state.ytJobs.filter((j) => j.status === 'active'),
        ...state.downloads.filter((d) => d.status === 'active'),
      ].filter(matchSearch);
    }
    if (state.activeTab === 'waiting') {
      return state.downloads.filter((d) => (d.status === 'waiting' || d.status === 'paused') && matchSearch(d));
    }
    if (state.activeTab === 'completed') {
      return state.downloads.filter((d) => (d.status === 'complete' || d.status === 'error') && matchSearch(d));
    }
    return [...state.ytJobs, ...state.downloads].filter(matchSearch);
  }

  function renderMainView() {
    const isSettings = state.activeTab === 'settings';
    els.downloadsStage.classList.toggle('hidden', isSettings);
    els.settingsStage.classList.toggle('hidden', !isSettings);
    els.searchBoxWrap.classList.toggle('hidden', isSettings);
    els.viewHeading.textContent = TAB_TITLES[state.activeTab] || 'İndirmeler';

    if (isSettings) {
      els.viewCount.textContent = 'Yapılandırma';
      els.btnPurgeCompleted.classList.add('hidden');
      return;
    }

    const hasCompleted = state.downloads.some((d) => d.status === 'complete' || d.status === 'error');
    els.btnPurgeCompleted.classList.toggle('hidden', !(state.activeTab === 'completed' && hasCompleted));

    const items = getFilteredItems();
    els.viewCount.textContent = `${items.length} öğe`;

    if (items.length === 0) {
      els.downloadList.innerHTML = '';
      els.emptyState.classList.remove('hidden');
      if (state.searchQuery.trim()) {
        els.emptyTitle.textContent = 'Aramanızla eşleşen indirme yok';
        els.emptyDesc.textContent = `"${state.searchQuery.trim()}" için sonuç bulunamadı. Arama kelimesini temizleyip tekrar deneyin.`;
      } else if (state.activeTab === 'media') {
        els.emptyTitle.textContent = 'Video / medya indirmesi bulunmuyor';
        els.emptyDesc.textContent = 'Üst menüdeki "Video İndir" butonuna tıklayarak açık lisanslı veya indirme yetkiniz olan medya bağlantılarını MP4/MP3 olarak kaydedebilirsiniz.';
      } else {
        els.emptyTitle.textContent = 'Bu görünümde indirme bulunmuyor';
        els.emptyDesc.textContent = 'Yeni bir bağlantı ekleyerek veya Velox Assistant eklentisiyle yakalayarak indirmeyi başlatabilirsiniz.';
      }
      return;
    }

    els.emptyState.classList.add('hidden');
    reconcileList(items);
  }

  /* Keyed DOM Güncellemesi (Hover ve Odak Korunur) */
  function reconcileList(items) {
    const existing = new Map();
    Array.from(els.downloadList.children).forEach((node) => {
      if (node.dataset && node.dataset.key) {
        existing.set(node.dataset.key, node);
      }
    });

    const wantedKeys = new Set();
    const fragment = document.createDocumentFragment();

    items.forEach((item) => {
      const key = `${item.kind}-${item.id}`;
      wantedKeys.add(key);
      let card = existing.get(key);
      if (!card) {
        card = createCardElement(item, key);
      } else {
        updateCardElement(card, item);
      }
      fragment.appendChild(card);
    });

    existing.forEach((node, key) => {
      if (!wantedKeys.has(key)) node.remove();
    });

    els.downloadList.appendChild(fragment);
  }

  function getCardIconSvg(item) {
    if (item.kind === 'media') {
      return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="m10 9 5 3-5 3V9z"/></svg>`;
    }
    return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M12 18v-6m0 6-3-3m3 3 3-3"/></svg>`;
  }

  function buildCardActionsHtml(item) {
    if (item.kind === 'media') {
      if (item.status === 'active') {
        return `
          <button type="button" class="card-btn btn-danger" data-action="cancelYt" data-id="${escapeHtml(item.jobId)}">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            <span>İptal</span>
          </button>
        `;
      }
      if (item.status === 'complete') {
        return `
          <button type="button" class="card-btn btn-cyan" data-action="openFolder" data-id="${escapeHtml(item.jobId)}" data-path="${escapeHtml(item.filePath)}">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
            <span>Klasörde Göster</span>
          </button>
          <button type="button" class="card-btn" data-action="openFile" data-id="${escapeHtml(item.jobId)}" data-path="${escapeHtml(item.filePath)}">
            <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 14 8-14 8V4z"/></svg>
            <span>Aç</span>
          </button>
        `;
      }
      return '';
    }

    const gid = escapeHtml(item.gid);
    if (item.status === 'complete') {
      const isArchive = /\.(zip|rar|7z|tar|tgz|gz)$/i.test(item.filename);
      const fp = escapeHtml(item.filePath || '');
      return `
        <button type="button" class="card-btn btn-cyan" data-action="openFolder" data-gid="${gid}" data-path="${fp}">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>
          <span>Klasörde Göster</span>
        </button>
        <button type="button" class="card-btn" data-action="openFile" data-gid="${gid}" data-path="${fp}">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14 21 3"/></svg>
          <span>Aç</span>
        </button>
        ${isArchive ? `
        <button type="button" class="card-btn" data-action="extractZip" data-gid="${gid}" data-path="${fp}">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 8v13H3V8M1 3h22v5H1zM10 12h4"/></svg>
          <span>Arşivi Çıkar</span>
        </button>` : ''}
        <button type="button" class="card-btn" data-action="hash" data-gid="${gid}" data-path="${fp}" data-filename="${escapeHtml(item.filename)}">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
          <span>SHA-256 Kontrol</span>
        </button>
        <button type="button" class="card-btn btn-danger" data-action="remove" data-gid="${gid}" data-path="${fp}">
          <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
          <span>Sil</span>
        </button>
      `;
    }

    const isActive = item.status === 'active';
    const fp = escapeHtml(item.filePath || '');
    return `
      <button type="button" class="card-btn btn-cyan" data-action="${isActive ? 'pause' : 'resume'}" data-gid="${gid}">
        ${isActive
          ? `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg><span>Duraklat</span>`
          : `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m6 4 14 8-14 8V4z"/></svg><span>Devam Et</span>`}
      </button>
      <button type="button" class="card-btn" data-action="promptAddMirror" data-gid="${gid}" data-filename="${escapeHtml(item.filename)}">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>
        <span>Ayna Ekle</span>
      </button>
      <button type="button" class="card-btn" data-action="promptUpdateUrl" data-gid="${gid}" data-filename="${escapeHtml(item.filename)}" data-url="${escapeHtml(item.url)}">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 16h5v5"/></svg>
        <span>Link Yenile</span>
      </button>
      <button type="button" class="card-btn btn-danger" data-action="remove" data-gid="${gid}" data-path="${fp}">
        <svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
        <span>Sil</span>
      </button>
    `;
  }

  function createCardElement(item, key) {
    const card = document.createElement('article');
    card.dataset.key = key;
    card.innerHTML = `
      <div class="dl-top">
        <div class="dl-identity">
          <div class="dl-type-icon" data-role="icon"></div>
          <div class="dl-name-wrap">
            <div class="dl-filename" data-role="filename"></div>
            <div class="dl-badges" data-role="badges"></div>
          </div>
        </div>
        <div class="dl-actions" data-role="actions"></div>
      </div>
      <div class="dl-metrics">
        <div class="dl-metrics-left" data-role="metrics"></div>
        <div class="dl-percent mono" data-role="percent"></div>
      </div>
      <div class="progress-track">
        <div class="progress-fill" data-role="bar"></div>
      </div>
      <div class="dl-error-banner hidden" data-role="errorBanner"></div>
    `;
    updateCardElement(card, item);
    return card;
  }

  function updateCardElement(card, item) {
    const statusClass = `is-${item.status}`;
    card.className = `dl-card glass-panel ${statusClass}`;

    const filenameEl = card.querySelector('[data-role="filename"]');
    if (filenameEl.textContent !== item.filename) {
      filenameEl.textContent = item.filename;
      filenameEl.title = item.filename;
    }

    const statusText = STATUS_LABELS[item.status] || item.status;
    const statusPillCls = item.status === 'active' ? 'pill-status-active'
      : item.status === 'complete' ? 'pill-status-complete'
        : item.status === 'error' ? 'pill-status-error'
          : 'pill-status-paused';

    const badgesSig = `${item.status}|${item.category || item.mode}|${item.host}`;
    const badgesEl = card.querySelector('[data-role="badges"]');
    if (badgesEl.dataset.sig !== badgesSig) {
      badgesEl.dataset.sig = badgesSig;
      badgesEl.innerHTML = `
        <span class="pill ${statusPillCls}">${escapeHtml(statusText)}</span>
        <span class="pill pill-cat">${escapeHtml(item.kind === 'media' ? `Video · ${item.mode}` : item.category)}</span>
        ${item.host ? `<span class="pill pill-host">${escapeHtml(item.host)}</span>` : ''}
      `;
      card.querySelector('[data-role="icon"]').innerHTML = getCardIconSvg(item);
    }

    const actionsSig = `${item.kind}|${item.status}|${item.filename}`;
    const actionsEl = card.querySelector('[data-role="actions"]');
    if (actionsEl.dataset.sig !== actionsSig) {
      actionsEl.dataset.sig = actionsSig;
      actionsEl.innerHTML = buildCardActionsHtml(item);
    }

    const metricsEl = card.querySelector('[data-role="metrics"]');
    if (item.kind === 'media') {
      metricsEl.innerHTML = `
        <span class="metric-chip metric-speed">Hız: <strong class="mono">${escapeHtml(item.speedText)}</strong></span>
        <span class="metric-chip">Kalan: <strong class="mono">${escapeHtml(item.etaText)}</strong></span>
        <span class="metric-chip">Biçim: <strong class="mono">${escapeHtml(item.mode)}</strong></span>
      `;
    } else {
      const speedPair = formatSpeedPair(item.speedBytes);
      const sizeStr = item.totalBytes > 0
        ? `${formatBytes(item.doneBytes)} / ${formatBytes(item.totalBytes)}`
        : formatBytes(item.doneBytes);
      const etaStr = item.status === 'active' ? formatEta(item.etaSec) : (item.status === 'complete' ? 'Tamamlandı' : '—');
      metricsEl.innerHTML = `
        <span class="metric-chip">Parça: <strong class="mono">${item.splits}</strong></span>
        <span class="metric-chip metric-speed">Hız: <strong class="mono">${item.status === 'active' ? speedPair.text : '0.0 MB/sn'}</strong></span>
        <span class="metric-chip">Boyut: <strong class="mono">${escapeHtml(sizeStr)}</strong></span>
        <span class="metric-chip">Kalan: <strong class="mono">${escapeHtml(etaStr)}</strong></span>
      `;
    }

    const pct = Math.min(100, Math.max(0, Number(item.progress) || 0));
    card.querySelector('[data-role="percent"]').textContent = `%${pct.toFixed(1)}`;
    card.querySelector('[data-role="bar"]').style.width = `${pct.toFixed(2)}%`;

    const errEl = card.querySelector('[data-role="errorBanner"]');
    if (item.errorMessage && item.status === 'error') {
      errEl.classList.remove('hidden');
      errEl.innerHTML = `
        <span>${escapeHtml(item.errorMessage)}</span>
        ${item.kind === 'file' ? `<button type="button" class="card-btn" data-action="promptUpdateUrl" data-gid="${escapeHtml(item.gid)}" data-filename="${escapeHtml(item.filename)}" data-url="${escapeHtml(item.url)}">Link Yenile</button>` : ''}
      `;
    } else {
      errEl.classList.add('hidden');
      errEl.innerHTML = '';
    }
  }

  /* 60fps Canvas Canlı Hız Grafiği */
  function initChartAndAura() {
    let pointerX = -999;
    let pointerY = -999;
    let auraRafPending = false;

    window.addEventListener('pointermove', (e) => {
      pointerX = e.clientX - 220;
      pointerY = e.clientY - 220;
      if (!auraRafPending) {
        auraRafPending = true;
        requestAnimationFrame(() => {
          els.cursorGlow.style.transform = `translate3d(${pointerX}px, ${pointerY}px, 0)`;
          auraRafPending = false;
        });
      }
    }, { passive: true });

    const canvas = els.speedChart;
    const ctx = canvas.getContext('2d');
    let cssW = 0;
    let cssH = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    const renderedPoints = new Array(HISTORY_LEN).fill(0);

    function resizeCanvas() {
      const rect = canvas.parentElement.getBoundingClientRect();
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cssW = Math.max(100, Math.floor(rect.width));
      cssH = Math.max(80, Math.floor(rect.height));
      canvas.width = Math.floor(cssW * dpr);
      canvas.height = Math.floor(cssH * dpr);
    }

    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(resizeCanvas).observe(canvas.parentElement);
    } else {
      window.addEventListener('resize', resizeCanvas);
    }
    resizeCanvas();

    let chartRafId = null;
    let needsDraw = true;

    function requestChartDraw() {
      needsDraw = true;
      if (!chartRafId && !document.hidden) {
        chartRafId = requestAnimationFrame(drawFrame);
      }
    }

    window.addEventListener('gigaload:speed-update', requestChartDraw);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        fetchStatus();
        requestChartDraw();
      }
    });

    function drawFrame() {
      chartRafId = null;
      if (document.hidden) return;

      let maxDiff = 0;
      for (let i = 0; i < HISTORY_LEN; i++) {
        const diff = state.speedHistory[i] - renderedPoints[i];
        if (Math.abs(diff) > 0.02) {
          renderedPoints[i] += diff * 0.22;
          maxDiff = Math.max(maxDiff, Math.abs(diff));
        } else {
          renderedPoints[i] = state.speedHistory[i];
        }
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);

      const isGameMode = state.settings.gameMode;
      const strokeColor = isGameMode ? '#f43f5e' : '#22d3ee';
      const fillTop = isGameMode ? 'rgba(244, 63, 94, 0.34)' : 'rgba(34, 211, 238, 0.32)';
      const fillBottom = isGameMode ? 'rgba(244, 63, 94, 0.0)' : 'rgba(34, 211, 238, 0.0)';

      // Kılavuz çizgileri
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
      ctx.lineWidth = 1;
      for (let g = 1; g <= 3; g++) {
        const y = Math.round((cssH / 4) * g) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(cssW, y);
        ctx.stroke();
      }

      const maxVal = Math.max(20, ...renderedPoints, state.settings.gameMode ? state.settings.gameModeLimitMB * 1.25 : 0);
      const padTop = 24;
      const padBottom = 6;
      const plotH = Math.max(20, cssH - padTop - padBottom);
      const stepX = cssW / (HISTORY_LEN - 1);

      const coords = renderedPoints.map((val, idx) => ({
        x: idx * stepX,
        y: padTop + plotH - (Math.min(val, maxVal) / maxVal) * plotH,
      }));

      // Alan dolgusu
      const grad = ctx.createLinearGradient(0, padTop, 0, cssH);
      grad.addColorStop(0, fillTop);
      grad.addColorStop(1, fillBottom);

      ctx.beginPath();
      ctx.moveTo(coords[0].x, cssH);
      ctx.lineTo(coords[0].x, coords[0].y);
      for (let i = 0; i < coords.length - 1; i++) {
        const xc = (coords[i].x + coords[i + 1].x) / 2;
        const yc = (coords[i].y + coords[i + 1].y) / 2;
        ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
      }
      const last = coords[coords.length - 1];
      ctx.lineTo(last.x, last.y);
      ctx.lineTo(last.x, cssH);
      ctx.closePath();
      ctx.fillStyle = grad;
      ctx.fill();

      // Üst parlak çizgi
      ctx.beginPath();
      ctx.moveTo(coords[0].x, coords[0].y);
      for (let i = 0; i < coords.length - 1; i++) {
        const xc = (coords[i].x + coords[i + 1].x) / 2;
        const yc = (coords[i].y + coords[i + 1].y) / 2;
        ctx.quadraticCurveTo(coords[i].x, coords[i].y, xc, yc);
      }
      ctx.lineTo(last.x, last.y);
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 2.2;
      ctx.shadowColor = strokeColor;
      ctx.shadowBlur = 10;
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Son nokta vurgusu
      ctx.beginPath();
      ctx.arc(last.x - 2, last.y, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();

      if (maxDiff > 0.05) {
        chartRafId = requestAnimationFrame(drawFrame);
      } else {
        needsDraw = false;
      }
    }

    requestChartDraw();
  }

  /* Modallar */
  function openModal(title, bodyHtml) {
    els.modalTitle.textContent = title;
    els.modalBody.innerHTML = bodyHtml;
    els.modalBackdrop.classList.remove('hidden');
    const firstInput = els.modalBody.querySelector('input, textarea, select');
    if (firstInput) setTimeout(() => firstInput.focus(), 30);
  }

  function closeModal() {
    els.modalBackdrop.classList.add('hidden');
    els.modalBody.innerHTML = '';
  }

  function openNewDownloadModal() {
    const defaultSplits = state.settings.splitCount || 16;
    openModal('Yeni İndirme Başlat', `
      <form id="modalNewDownloadForm" class="modal-form">
        <div class="field-group">
          <label for="ndUrl">İndirme Bağlantısı / Ayna Linkler (Her satıra 1 ayna URL)</label>
          <textarea id="ndUrl" class="textarea-input mono" style="min-height: 76px;" required placeholder="https://gofile.io/dosya.rar&#10;(İsteğe bağlı) İkinci ayna sunucu linki — hızı birleştirir"></textarea>
        </div>
        <div class="field-group">
          <label for="ndFilename">Dosya Adı (İsteğe Bağlı)</label>
          <input type="text" id="ndFilename" class="text-input" placeholder="Boş bırakırsanız otomatik algılanır" />
        </div>
        <div class="field-row-2">
          <div class="field-group">
            <label for="ndCategory">Kategori</label>
            <select id="ndCategory" class="select-input">
              <option value="auto">Otomatik Algıla</option>
              <option value="software">Yazılım</option>
              <option value="game">Oyun</option>
              <option value="video">Video</option>
              <option value="archive">Arşiv</option>
              <option value="document">Belge</option>
            </select>
          </div>
          <div class="field-group">
            <label for="ndSplits">Parça Sayısı</label>
            <select id="ndSplits" class="select-input mono">
              <option value="8" ${defaultSplits === 8 ? 'selected' : ''}>8 Parça</option>
              <option value="16" ${defaultSplits === 16 ? 'selected' : ''}>16 Parça</option>
              <option value="32" ${defaultSplits === 32 ? 'selected' : ''}>32 Parça</option>
            </select>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="card-btn" data-close-modal="true">Vazgeç</button>
          <button type="submit" class="action-btn action-primary">İndirmeyi Başlat</button>
        </div>
      </form>
    `);

    document.getElementById('modalNewDownloadForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('ndUrl').value.trim();
      const filename = document.getElementById('ndFilename').value.trim();
      const category = document.getElementById('ndCategory').value;
      const splits = Number(document.getElementById('ndSplits').value);
      if (!url) return;

      try {
        await postWithFallback(['/api/download', '/api/add'], {
          url,
          filename: filename || undefined,
          category,
          splits,
        });
        closeModal();
        showToast('İndirme kuyruğa eklendi', 'success');
        fetchStatus();
      } catch (err) {
        showToast(err.message || 'İndirme başlatılamadı', 'error');
      }
    });
  }

  function openBatchModal() {
    openModal('Toplu Bağlantı Ekle', `
      <form id="modalBatchForm" class="modal-form">
        <div class="field-group">
          <label for="batchUrls">Her satıra bir bağlantı yapıştırın</label>
          <textarea id="batchUrls" class="textarea-input mono" required placeholder="https://ornek.com/parca1.zip&#10;https://ornek.com/parca2.zip"></textarea>
        </div>
        <div class="field-row-2">
          <div class="field-group">
            <label for="batchCategory">Kategori</label>
            <select id="batchCategory" class="select-input">
              <option value="auto">Otomatik Algıla</option>
              <option value="software">Yazılım</option>
              <option value="game">Oyun</option>
              <option value="archive">Arşiv</option>
              <option value="video">Video</option>
              <option value="document">Belge</option>
            </select>
          </div>
          <div class="field-group">
            <label for="batchSplits">Parça Sayısı</label>
            <select id="batchSplits" class="select-input mono">
              <option value="8">8 Parça</option>
              <option value="16" selected>16 Parça</option>
              <option value="32">32 Parça</option>
            </select>
          </div>
        </div>
        <p class="modal-hint" id="batchCounter">Geçerli bağlantı sayısı: 0</p>
        <div class="modal-footer">
          <button type="button" class="card-btn" data-close-modal="true">Vazgeç</button>
          <button type="submit" class="action-btn action-primary">Tümünü Sıraya Al</button>
        </div>
      </form>
    `);

    const ta = document.getElementById('batchUrls');
    const counter = document.getElementById('batchCounter');
    const parseUrls = () => ta.value
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => /^https?:\/\//i.test(line));

    ta.addEventListener('input', () => {
      counter.textContent = `Geçerli bağlantı sayısı: ${parseUrls().length}`;
    });

    document.getElementById('modalBatchForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const urls = parseUrls();
      if (urls.length === 0) {
        showToast('En az bir geçerli http/https bağlantısı girin', 'error');
        return;
      }
      const category = document.getElementById('batchCategory').value;
      const splits = Number(document.getElementById('batchSplits').value);

      try {
        try {
          await apiRequest('/api/batch', {
            method: 'POST',
            body: JSON.stringify({ urls, category, splits }),
          });
        } catch (err) {
          if (err.status !== 404 && err.status !== 405) throw err;
          for (const url of urls) {
            await postWithFallback(['/api/download', '/api/add'], { url, category, splits });
          }
        }
        closeModal();
        showToast(`${urls.length} bağlantı sıraya eklendi`, 'success');
        fetchStatus();
      } catch (err) {
        showToast(err.message || 'Toplu ekleme başarısız', 'error');
      }
    });
  }

  function openVideoModal() {
    openModal('Video / Medya İndir', `
      <form id="modalVideoForm" class="modal-form">
        <div class="field-group">
          <label for="ytUrl">Açık Medya veya Yayın Bağlantısı (Video / m3u8)</label>
          <input type="url" id="ytUrl" class="text-input mono" required placeholder="https://ornek.com/medya-baglantisi" />
        </div>
        <p class="modal-hint" style="font-size:11.5px; opacity:0.8;">Yalnızca indirme hakkına sahip olduğunuz, açık lisanslı veya kişisel arşiv kapsamındaki bağlantıları kullanın; DRM korumalı akışları desteklemez.</p>
        <div class="field-group">
          <label>Çıktı Biçimi</label>
          <div class="radio-cards" id="ytModeCards">
            <label class="radio-card selected">
              <input type="radio" name="ytMode" value="mp4" checked />
              <strong>En İyi MP4</strong>
              <span>En yüksek çözünürlüklü video ve ses</span>
            </label>
            <label class="radio-card">
              <input type="radio" name="ytMode" value="mp3" />
              <strong>Sadece Ses MP3</strong>
              <span>Yüksek kaliteli ses dosyası olarak çıkar</span>
            </label>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="card-btn" data-close-modal="true">Vazgeç</button>
          <button type="submit" class="action-btn action-primary">Video İndirmeyi Başlat</button>
        </div>
      </form>
    `);

    const cards = document.getElementById('ytModeCards');
    cards.addEventListener('change', () => {
      cards.querySelectorAll('.radio-card').forEach((card) => {
        card.classList.toggle('selected', card.querySelector('input').checked);
      });
    });

    document.getElementById('modalVideoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const url = document.getElementById('ytUrl').value.trim();
      const mode = document.querySelector('input[name="ytMode"]:checked').value;
      if (!url) return;

      try {
        await postWithFallback(['/api/video', '/api/yt-download', '/api/yt'], {
          url,
          mode,
          format: mode,
        });
        closeModal();
        showToast(`Video (${mode.toUpperCase()}) indirme başlatıldı`, 'success');
        if (state.activeTab !== 'all' && state.activeTab !== 'media') {
          setActiveTab('media');
        }
        fetchStatus();
      } catch (err) {
        showToast(err.message || 'Video indirme başlatılamadı', 'error');
      }
    });
  }

  function openUpdateUrlModal(gid, filename, currentUrl) {
    openModal('Süresi Dolan Bağlantıyı Yenile', `
      <form id="modalUpdateUrlForm" class="modal-form">
        <p class="modal-hint"><strong>${escapeHtml(filename)}</strong> indirmesine kaldığı yerden devam etmek için yeni indirme bağlantısını yapıştırın.</p>
        <div class="field-group">
          <label for="newUrlInput">Yeni Bağlantı Adresi</label>
          <input type="url" id="newUrlInput" class="text-input mono" required value="${escapeHtml(currentUrl || '')}" placeholder="https://..." />
        </div>
        <div class="modal-footer">
          <button type="button" class="card-btn" data-close-modal="true">Vazgeç</button>
          <button type="submit" class="action-btn action-primary">Bağlantıyı Güncelle</button>
        </div>
      </form>
    `);

    document.getElementById('modalUpdateUrlForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const newUrl = document.getElementById('newUrlInput').value.trim();
      if (!newUrl) return;
      try {
        await apiRequest('/api/action', {
          method: 'POST',
          body: JSON.stringify({ action: 'updateUrl', gid, newUrl }),
        });
        closeModal();
        showToast('Bağlantı yenilendi, indirme devam ediyor', 'success');
        fetchStatus();
      } catch (err) {
        showToast(err.message || 'Bağlantı güncellenemedi', 'error');
      }
    });
  }

  function openHashModal(filename, hashValue) {
    openModal('SHA-256 Bütünlük Doğrulama', `
      <div class="modal-form">
        <p class="modal-hint"><strong>${escapeHtml(filename)}</strong> dosyası için hesaplanan SHA-256 özeti:</p>
        <div class="hash-result-box" id="hashValueBox">${escapeHtml(hashValue)}</div>
        <div class="field-group">
          <label for="hashCompareInput">Karşılaştırılacak Beklenen SHA-256 (İsteğe Bağlı)</label>
          <input type="text" id="hashCompareInput" class="text-input mono" placeholder="Beklenen SHA-256 kodunu buraya yapıştırın..." />
        </div>
        <div id="hashCompareResult" class="hash-match-status hidden"></div>
        <div class="modal-footer">
          <button type="button" class="card-btn btn-cyan" id="btnCopyHash">SHA-256 Kopyala</button>
          <button type="button" class="card-btn" data-close-modal="true">Kapat</button>
        </div>
      </div>
    `);

    document.getElementById('btnCopyHash').addEventListener('click', () => {
      copyToClipboard(hashValue, 'SHA-256 değeri panoya kopyalandı');
    });

    const cmpInput = document.getElementById('hashCompareInput');
    const cmpRes = document.getElementById('hashCompareResult');
    cmpInput.addEventListener('input', () => {
      const val = cmpInput.value.trim().toLowerCase();
      if (!val) {
        cmpRes.classList.add('hidden');
        return;
      }
      cmpRes.classList.remove('hidden');
      if (val === String(hashValue).trim().toLowerCase()) {
        cmpRes.className = 'hash-match-status hash-match-ok';
        cmpRes.textContent = 'Doğrulandı: Dosya bütünlüğü birebir eşleşiyor.';
      } else {
        cmpRes.className = 'hash-match-status hash-match-bad';
        cmpRes.textContent = 'Uyuşmuyor: Girilen SHA-256 değeri dosya ile aynı değil.';
      }
    });
  }

  function openChromeGuideModal() {
    const extPath = state.extensionPath || DEFAULT_EXT_PATH;
    openModal('Tarayıcı Eklentisi Kurulum Rehberi (Chromium)', `
      <div class="modal-form">
        <p class="modal-hint">Tarayıcı indirmelerini tek tıkla GigaLoad Pro motoruna yönlendirmek için aşağıdaki adımları izleyin:</p>
        <div class="guide-steps">
          <div class="guide-step">
            <span class="step-num">1</span>
            <div style="min-width:0; flex:1;">
              <strong>Tarayıcı Uzantılar sayfasını açın</strong>
              <p class="modal-hint">Adres çubuğuna chrome://extensions veya edge://extensions yazıp Enter'a basın.</p>
              <div class="copy-box">
                <code>chrome://extensions</code>
                <button type="button" class="card-btn btn-cyan" id="btnCopyChromeUrl">Kopyala</button>
              </div>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">2</span>
            <div>
              <strong>Geliştirici Modunu açın</strong>
              <p class="modal-hint">Sayfanın sağ üst köşesindeki "Geliştirici modu" anahtarını aktif konuma getirin.</p>
            </div>
          </div>
          <div class="guide-step">
            <span class="step-num">3</span>
            <div style="min-width:0; flex:1;">
              <strong>Paketsiz Öğe Yükle ile klasörü seçin</strong>
              <p class="modal-hint">Sol üstteki "Paketsiz öğe yükle" butonuna basıp aşağıdaki yolu yapıştırın:</p>
              <div class="copy-box">
                <code title="${escapeHtml(extPath)}">${escapeHtml(extPath)}</code>
                <button type="button" class="card-btn btn-cyan" id="btnCopyExtPath">Yolu Kopyala</button>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-footer">
          <button type="button" class="action-btn action-primary" data-close-modal="true">Tamam</button>
        </div>
      </div>
    `);

    document.getElementById('btnCopyChromeUrl').addEventListener('click', () => {
      copyToClipboard('chrome://extensions', 'chrome://extensions adresi kopyalandı');
    });
    document.getElementById('btnCopyExtPath').addEventListener('click', () => {
      copyToClipboard(extPath, 'Eklenti klasör yolu panoya kopyalandı');
    });
  }

  /* Aksiyon Yöneticisi */
  async function sendAction(payload, successMessage) {
    const res = await apiRequest('/api/action', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (successMessage) showToast(successMessage, 'success');
    await fetchStatus();
    return res;
  }

  async function toggleGameMode() {
    const nextState = !state.settings.gameMode;
    try {
      try {
        await apiRequest('/api/action', {
          method: 'POST',
          body: JSON.stringify({ action: 'gameMode', enabled: nextState }),
        });
      } catch (err) {
        if (err.status !== 400 && err.status !== 404) throw err;
        await apiRequest('/api/settings', {
          method: 'POST',
          body: JSON.stringify({ ...state.settings, gameMode: nextState }),
        });
      }
      state.settings.gameMode = nextState;
      renderDockAndTelemetry();
      showToast(
        nextState ? 'Oyun Modu açıldı: Düşük gecikme hız sınırı devrede' : 'Oyun Modu kapatıldı: Sınırsız hız aktif',
        nextState ? 'info' : 'success'
      );
      fetchStatus();
    } catch (err) {
      showToast(err.message || 'Oyun modu değiştirilemedi', 'error');
    }
  }

  function setActiveTab(tab) {
    state.activeTab = tab;
    els.dockNav.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    renderMainView();
  }

  /* Olay Bağlayıcıları */
  function bindEvents() {
    els.dockNav.addEventListener('click', (e) => {
      const btn = e.target.closest('.nav-item');
      if (!btn || !btn.dataset.tab) return;
      setActiveTab(btn.dataset.tab);
    });

    els.searchInput.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      renderMainView();
    });

    els.btnNewDownload.addEventListener('click', openNewDownloadModal);
    els.btnEmptyAdd.addEventListener('click', openNewDownloadModal);
    els.btnBatchLinks.addEventListener('click', openBatchModal);
    els.btnVideoDownload.addEventListener('click', openVideoModal);
    els.btnOpenChromeGuide.addEventListener('click', openChromeGuideModal);
    els.btnGameMode.addEventListener('click', toggleGameMode);

    els.btnPauseAll.addEventListener('click', async () => {
      try {
        await sendAction({ action: 'pauseAll' }, 'Tüm indirmeler duraklatıldı');
      } catch (err) {
        showToast(err.message || 'Duraklatma başarısız', 'error');
      }
    });

    els.btnResumeAll.addEventListener('click', async () => {
      try {
        await sendAction({ action: 'resumeAll' }, 'Tüm indirmeler devam ettiriliyor');
      } catch (err) {
        showToast(err.message || 'Devam ettirme başarısız', 'error');
      }
    });

    els.btnPurgeCompleted.addEventListener('click', async () => {
      try {
        await sendAction({ action: 'purgeStopped' }, 'Tamamlanan kayıtlar listeden temizlendi');
      } catch (err) {
        showToast(err.message || 'Temizleme başarısız', 'error');
      }
    });

    // Liste kartı aksiyon delegasyonu
    els.downloadList.addEventListener('click', async (e) => {
      const btn = e.target.closest('button[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      const gid = btn.dataset.gid;
      const id = btn.dataset.id;
      const filename = btn.dataset.filename || '';

      if (action === 'promptUpdateUrl') {
        openUpdateUrlModal(gid, filename, btn.dataset.url || '');
        return;
      }

      if (action === 'promptAddMirror') {
        openModal('Ayna (Mirror) Sunucu Ekle', `
          <form id="modalMirrorForm" class="modal-form">
            <p class="modal-info"><strong>${escapeHtml(filename)}</strong> indirmesini hızlandırmak için aynı dosyanın alternatif sunucu linkini yapıştırın.</p>
            <div class="field-group">
              <label for="mirrorUrlInput">Alternatif (Ayna) URL</label>
              <input type="url" id="mirrorUrlInput" class="text-input mono" required placeholder="https://alternatif-sunucu.com/ayni-dosya.rar" />
            </div>
            <div class="modal-footer">
              <button type="button" class="card-btn" data-close-modal="true">Vazgeç</button>
              <button type="submit" class="action-btn action-primary">Aynayı Bağla</button>
            </div>
          </form>
        `);
        document.getElementById('modalMirrorForm').addEventListener('submit', async (ev) => {
          ev.preventDefault();
          const newUrl = document.getElementById('mirrorUrlInput').value.trim();
          if (!newUrl) return;
          try {
            await sendAction({ action: 'addMirror', gid, newUrl }, 'Ayna sunucu bağlandı, hız birleştiriliyor');
            closeModal();
          } catch (err) {
            showToast(err.message || 'Ayna eklenemedi', 'error');
          }
        });
        return;
      }

      if (btn.disabled) return;
      btn.disabled = true;

      try {
        if (action === 'hash') {
          showToast('SHA-256 hesaplanıyor...', 'info');
          const res = await apiRequest('/api/action', {
            method: 'POST',
            body: JSON.stringify({ action: 'hash', gid }),
          });
          const hashVal = res.hash || res.sha256 || res.digest;
          if (!hashVal) throw new Error('SHA-256 sonucu alınamadı');
          openHashModal(filename, hashVal);
        } else if (action === 'cancelYt') {
          await sendAction({ action: 'cancelYt', id, jobId: id }, 'Video indirmesi iptal edildi');
        } else {
          const msgMap = {
            pause: 'İndirme duraklatıldı',
            resume: 'İndirme devam ediyor',
            remove: 'Dosya diskten ve listeden silindi',
            openFolder: 'Klasör açılıyor',
            openFile: 'Dosya açılıyor',
            extractZip: 'Arşiv klasöre çıkarılıyor',
          };
          await sendAction(
            {
              action,
              gid,
              id,
              deleteFiles: action === 'remove' ? true : undefined,
              filePath: btn.dataset.path || undefined
            },
            msgMap[action] || 'İşlem tamamlandı'
          );
        }
      } catch (err) {
        showToast(err.message || 'İşlem gerçekleştirilemedi', 'error');
      } finally {
        btn.disabled = false;
      }
    });

    if (els.afterCompleteSelect) {
      els.afterCompleteSelect.addEventListener('change', async () => {
        const mode = els.afterCompleteSelect.value;
        const labels = {
          none: 'Bitince işlem yapılmayacak',
          shutdown: 'Tüm indirmeler bitince PC kapatılacak',
          sleep: 'Tüm indirmeler bitince PC uyku moduna alınacak'
        };
        try {
          await sendAction({ action: 'setAfterComplete', mode }, labels[mode] || 'Güncellendi');
        } catch (err) {
          showToast(err.message || 'Ayarlanamadı', 'error');
        }
      });
    }

    // Ayarlar formu
    els.settingsForm.addEventListener('input', () => {
      state.settingsDirty = true;
      els.settingsDirtyNote.classList.remove('hidden');
    });

    els.splitSelector.addEventListener('click', (e) => {
      const btn = e.target.closest('.seg-btn');
      if (!btn) return;
      setSplitUI(Number(btn.dataset.splits));
      state.settingsDirty = true;
      els.settingsDirtyNote.classList.remove('hidden');
    });

    els.settingsForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const payload = {
        downloadDir: els.setDownloadDir.value.trim(),
        autoCategorize: els.setAutoCategorize.checked,
        autoExtractZip: els.setAutoExtractZip.checked,
        autoDeleteArchive: els.setAutoDeleteArchive ? els.setAutoDeleteArchive.checked : true,
        smartQueue: els.setSmartQueue.checked,
        gameMode: Boolean(state.settings.gameMode),
        gameModeLimitMB: Number(els.setGameModeLimit.value) || 12,
        globalSpeedLimitMB: Math.max(0, Number(els.setGlobalLimit.value) || 0),
        lineSpeedMbps: els.setLineSpeedMbps ? Math.max(0, Math.min(10000, Number(els.setLineSpeedMbps.value) || 0)) : 100,
        splitCount: Number(els.setSplitCount.value) || 16,
      };
      try {
        await apiRequest('/api/settings', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        state.settings = { ...state.settings, ...payload };
        state.settingsDirty = false;
        els.settingsDirtyNote.classList.add('hidden');
        showToast('Ayarlar kaydedildi ve uygulandı', 'success');
        fetchStatus();
      } catch (err) {
        showToast(err.message || 'Ayarlar kaydedilemedi', 'error');
      }
    });

    // Modal kapatma
    els.btnCloseModal.addEventListener('click', closeModal);
    els.modalBackdrop.addEventListener('click', (e) => {
      if (e.target === els.modalBackdrop || e.target.closest('[data-close-modal="true"]')) {
        closeModal();
      }
    });
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !els.modalBackdrop.classList.contains('hidden')) {
        closeModal();
      }
    });
  }

  /* Başlatma */
  function init() {
    cacheElements();
    bindEvents();
    initChartAndAura();
    fetchStatus();
    state.pollTimer = setInterval(() => {
      if (!document.hidden) fetchStatus();
    }, 1500);
  }

  document.addEventListener('DOMContentLoaded', init);
})();
