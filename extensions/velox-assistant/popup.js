(function () {
  'use strict';

  var DEFAULTS = {
    accent: '#FF453A',
    oled: false,
    mode: 'auto'
  };

  var MEDIA_HOST_RE = /(youtube\.com|youtu\.be|kick\.com|twitch\.tv|tiktok\.com|instagram\.com|x\.com|twitter\.com|vimeo\.com)/i;
  var FILE_EXT_RE = /\.(zip|rar|7z|tar|gz|iso|exe|msi|apk|mp4|mkv|webm|mp3|flac|pdf)(\?|#|$)/i;

  document.addEventListener('pointermove', function (e) {
    var card = e.target.closest('.card');
    if (!card) return;
    var r = card.getBoundingClientRect();
    card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    card.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }, { passive: true });

  function loadPrefs(cb) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(DEFAULTS, cb);
      return;
    }
    try {
      var raw = localStorage.getItem('velox_ext_prefs');
      cb(raw ? Object.assign({}, DEFAULTS, JSON.parse(raw)) : Object.assign({}, DEFAULTS));
    } catch (e) {
      cb(Object.assign({}, DEFAULTS));
    }
  }

  function savePrefs(prefs) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set(prefs);
      return;
    }
    try {
      localStorage.setItem('velox_ext_prefs', JSON.stringify(prefs));
    } catch (e) {}
  }

  function applyPrefs(p) {
    document.documentElement.setAttribute('data-oled', p.oled ? 'true' : 'false');
    document.documentElement.style.setProperty('--accent', p.accent || DEFAULTS.accent);

    document.querySelectorAll('[data-accent]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-accent') === p.accent);
    });
    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.classList.toggle('active', b.getAttribute('data-mode') === p.mode);
    });
    var oledBtn = document.getElementById('oled-toggle');
    if (oledBtn) oledBtn.classList.toggle('active', Boolean(p.oled));
  }

  var activeTabUrl = '';
  function detectTabKind(url) {
    var badge = document.getElementById('tab-kind-badge');
    if (!badge) return;
    if (!/^https?:\/\//i.test(url)) {
      badge.textContent = 'Yerel';
    } else if (FILE_EXT_RE.test(url)) {
      badge.textContent = 'Dosya';
    } else if (MEDIA_HOST_RE.test(url)) {
      badge.textContent = 'Medya';
    } else {
      badge.textContent = 'Sayfa';
    }
  }

  function initActiveTab() {
    var box = document.getElementById('active-tab-url');
    if (typeof chrome !== 'undefined' && chrome.tabs && chrome.tabs.query) {
      chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
        if (tabs && tabs[0] && tabs[0].url) {
          activeTabUrl = tabs[0].url;
          if (box) box.textContent = activeTabUrl;
          detectTabKind(activeTabUrl);
        }
      });
    } else if (box) {
      activeTabUrl = window.location.href;
      box.textContent = activeTabUrl;
      detectTabKind(activeTabUrl);
    }
  }

  function checkGigaLoad() {
    var pill = document.getElementById('giga-pill');
    var txt = document.getElementById('giga-pill-text');
    fetch('http://127.0.0.1:47890/api/status')
      .then(function (r) {
        if (!r.ok) throw new Error('offline');
        if (pill) pill.classList.add('online');
        if (txt) txt.textContent = 'GigaLoad Aktif';
      })
      .catch(function () {
        if (pill) pill.classList.remove('online');
        if (txt) txt.textContent = 'GigaLoad Kapalı';
      });
  }

  loadPrefs(function (prefs) {
    var state = Object.assign({}, DEFAULTS, prefs);
    applyPrefs(state);

    document.querySelectorAll('[data-accent]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.accent = b.getAttribute('data-accent');
        savePrefs(state);
        applyPrefs(state);
      });
    });

    document.querySelectorAll('[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () {
        state.mode = b.getAttribute('data-mode');
        savePrefs(state);
        applyPrefs(state);
      });
    });

    var oledBtn = document.getElementById('oled-toggle');
    if (oledBtn) {
      oledBtn.addEventListener('click', function () {
        state.oled = !state.oled;
        savePrefs(state);
        applyPrefs(state);
      });
    }

    var copyBtn = document.getElementById('copy-url-btn');
    var copyLabel = document.getElementById('copy-url-label');
    if (copyBtn) {
      var origCopySvg = copyBtn.querySelector('svg') ? copyBtn.querySelector('svg').outerHTML : '';
      copyBtn.addEventListener('click', function () {
        if (!activeTabUrl) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(activeTabUrl).then(function () {
            var ico = copyBtn.querySelector('svg');
            if (ico) ico.outerHTML = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#30D158" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ext-check-draw" d="M20 6 9 17l-5-5"/></svg>';
            if (copyLabel) copyLabel.textContent = 'Kopyalandı';
            copyBtn.style.borderColor = 'rgba(48, 209, 88, 0.55)';
            setTimeout(function () {
              var curIco = copyBtn.querySelector('svg');
              if (curIco && origCopySvg) curIco.outerHTML = origCopySvg;
              if (copyLabel) copyLabel.textContent = 'Linki Kopyala';
              copyBtn.style.borderColor = '';
            }, 1450);
          }).catch(function () {});
        }
      });
    }

    var sendBtn = document.getElementById('send-giga-btn');
    if (sendBtn) {
      var origSendHtml = sendBtn.innerHTML;
      sendBtn.addEventListener('click', function () {
        var msg = document.getElementById('bridge-msg');
        if (!/^https?:\/\//i.test(activeTabUrl)) {
          sendBtn.classList.remove('is-launching', 'is-done', 'is-warn');
          void sendBtn.offsetWidth;
          sendBtn.classList.add('is-warn');
          if (msg) msg.textContent = 'Gönderilecek geçerli bir http/https sekmesi yok.';
          return;
        }

        sendBtn.classList.remove('is-done', 'is-warn');
        sendBtn.classList.add('is-launching');

        var useVideoApi = state.mode === 'mp4' || state.mode === 'mp3' || (state.mode === 'auto' && MEDIA_HOST_RE.test(activeTabUrl));
        var endpoint = useVideoApi ? 'http://127.0.0.1:47890/api/video' : 'http://127.0.0.1:47890/api/download';
        var payload = useVideoApi
          ? { url: activeTabUrl, mode: state.mode === 'mp3' ? 'mp3' : 'mp4' }
          : { url: activeTabUrl, splits: 16 };

        fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        })
          .then(function (r) {
            if (!r.ok) throw new Error('HTTP ' + r.status);
            sendBtn.classList.remove('is-launching');
            sendBtn.classList.add('is-done');
            sendBtn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#86EFAC" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path class="ext-check-draw" d="M20 6 9 17l-5-5"/></svg><span>GigaLoad\'a İletildi</span>';
            setTimeout(function () {
              sendBtn.classList.remove('is-done');
              sendBtn.innerHTML = origSendHtml;
            }, 1900);
            if (msg) {
              msg.textContent = useVideoApi
                ? 'Medya görevi GigaLoad Pro\'ya iletildi.'
                : 'Dosya indirmesi GigaLoad Pro\'ya iletildi.';
            }
          })
          .catch(function () {
            sendBtn.classList.remove('is-launching');
            sendBtn.classList.add('is-warn');
            setTimeout(function () { sendBtn.classList.remove('is-warn'); }, 650);
            if (msg) msg.textContent = 'GigaLoad Pro kapalı (127.0.0.1:47890). Velox-Suite ile açın.';
          });
      });
    }
  });

  initActiveTab();
  checkGigaLoad();
})();
