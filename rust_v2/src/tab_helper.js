(function () {
  'use strict';
  if (window.__VELOX_TAB_HELPER_INIT__) return;
  window.__VELOX_TAB_HELPER_INIT__ = true;

  function postVelox(msg) {
    try {
      if (window.chrome && window.chrome.webview && window.chrome.webview.postMessage) {
        window.chrome.webview.postMessage(msg);
      }
    } catch (_) {}
  }

  function isValidHttpUrl(href) {
    if (!href) return false;
    try {
      var u = new URL(href, location.href);
      return u.protocol === 'http:' || u.protocol === 'https:';
    } catch (_) {
      return false;
    }
  }

  function cleanTitle(raw, url) {
    var t = (raw || '').replace(/\s+/g, ' ').trim();
    if (!t || t.length < 2) {
      try {
        var u = new URL(url);
        t = u.hostname.replace(/^www\./, '');
        if (u.pathname && u.pathname !== '/') {
          var seg = u.pathname.split('/').filter(Boolean)[0] || '';
          if (seg && seg !== 'watch') t += '/' + seg;
        }
      } catch (_) {
        t = 'Yeni Sekme';
      }
    }
    return t.length > 26 ? t.slice(0, 24) + '..' : t;
  }

  function extractLinkInfo(el) {
    if (!el || !el.closest) return null;
    var a = el.closest('a[href]');
    if (!a) {
      var card = el.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-video-renderer, ytd-grid-video-renderer, yt-lockup-view-model');
      if (card) {
        a = card.querySelector('a#video-title-link[href], a#video-title[href], a#thumbnail[href], a[href*="/watch"], a[href*="/shorts/"]');
      }
    }
    if (!a) return null;
    var href = a.href || a.getAttribute('href') || '';
    if (!href || href.charAt(0) === '#' || !isValidHttpUrl(href)) return null;
    var absUrl = '';
    try { absUrl = new URL(href, location.href).href; } catch (_) { return null; }

    var title = a.getAttribute('title') || a.getAttribute('aria-label') || a.textContent || '';
    if ((!title || title.trim().length < 3)) {
      var container = a.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-video-renderer, ytd-grid-video-renderer, yt-lockup-view-model');
      if (container) {
        var tEl = container.querySelector('#video-title, #video-title-link, h3 a, h3 span');
        if (tEl) title = tEl.textContent || tEl.getAttribute('title') || '';
      }
    }
    return { url: absUrl, title: cleanTitle(title, absUrl) };
  }

  var toastEl = null;
  var toastTimer = null;
  function showToast(text) {
    try {
      if (!document.body) return;
      if (!toastEl) {
        toastEl = document.createElement('div');
        toastEl.id = '__vx_bgtab_toast';
        toastEl.style.cssText = [
          'position:fixed', 'right:18px', 'bottom:18px', 'z-index:2147483647',
          'padding:8px 14px', 'border-radius:999px',
          'background:rgba(16,18,26,0.92)', 'color:#f5f5f7',
          'border:1px solid rgba(255,255,255,0.16)',
          'box-shadow:0 12px 32px rgba(0,0,0,0.45)',
          'backdrop-filter:blur(16px)', '-webkit-backdrop-filter:blur(16px)',
          'font:600 12px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
          'pointer-events:none', 'opacity:0', 'transform:translateY(8px)',
          'transition:opacity 0.18s ease, transform 0.18s ease'
        ].join(';');
        document.body.appendChild(toastEl);
      }
      toastEl.textContent = text;
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateY(0)';
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        if (toastEl) {
          toastEl.style.opacity = '0';
          toastEl.style.transform = 'translateY(8px)';
        }
      }, 1700);
    } catch (_) {}
  }

  function openInTab(info, bg) {
    if (!info || !info.url) return;
    postVelox('velox:open_bg_tab:' + JSON.stringify({
      url: info.url,
      title: info.title || '',
      bg: !!bg
    }));
    showToast(bg ? ('Arka planda sekmeye eklendi: ' + info.title) : ('Yeni sekmede açılıyor: ' + info.title));
  }

  // 1. Orta Tik (Middle Click) & Ctrl+Tik / Cmd+Tik Yakalayici
  var middleDownLink = null;
  document.addEventListener('mousedown', function (e) {
    if (e.button === 1) {
      var info = extractLinkInfo(e.target);
      if (info) {
        middleDownLink = info;
        e.preventDefault();
        e.stopPropagation();
      } else {
        middleDownLink = null;
      }
    }
  }, true);

  document.addEventListener('auxclick', function (e) {
    if (e.button === 1) {
      var info = extractLinkInfo(e.target) || middleDownLink;
      middleDownLink = null;
      if (info) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        openInTab(info, true);
      }
    }
  }, true);

  document.addEventListener('click', function (e) {
    if (e.button === 0 && (e.ctrlKey || e.metaKey) && !e.altKey) {
      var info = extractLinkInfo(e.target);
      if (info) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        openInTab(info, !e.shiftKey);
      }
    }
  }, true);

  // 2. Ozel Link Sag Tik Menusu (Arka Planda Ac / Ac ve Gec / Kopyala)
  var menuEl = null;
  var menuInfo = null;
  function closeMenu() {
    if (menuEl) menuEl.style.display = 'none';
    menuInfo = null;
  }

  function ensureMenu() {
    if (menuEl || !document.body) return menuEl;
    menuEl = document.createElement('div');
    menuEl.id = '__vx_ctx_menu';
    menuEl.style.cssText = [
      'position:fixed', 'display:none', 'z-index:2147483647', 'min-width:220px',
      'padding:6px', 'border-radius:14px',
      'background:rgba(18,20,28,0.95)', 'color:#f5f5f7',
      'border:1px solid rgba(255,255,255,0.14)',
      'box-shadow:0 18px 46px rgba(0,0,0,0.58)',
      'backdrop-filter:blur(20px)', '-webkit-backdrop-filter:blur(20px)',
      'font:500 12.5px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif'
    ].join(';');

    function makeItem(label, hint, onClick) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.style.cssText = [
        'width:100%', 'display:flex', 'align-items:center', 'justify-content:space-between',
        'gap:10px', 'padding:8px 10px', 'border:none', 'border-radius:9px',
        'background:transparent', 'color:#f5f5f7', 'cursor:pointer', 'text-align:left',
        'font:500 12.5px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
        'transition:background 0.12s ease'
      ].join(';');
      var sp1 = document.createElement('span');
      sp1.textContent = label;
      btn.appendChild(sp1);
      if (hint) {
        var sp2 = document.createElement('span');
        sp2.textContent = hint;
        sp2.style.cssText = 'font-size:10.5px;color:#8e8e93;';
        btn.appendChild(sp2);
      }
      btn.addEventListener('mouseenter', function () { btn.style.background = 'rgba(10,132,255,0.24)'; });
      btn.addEventListener('mouseleave', function () { btn.style.background = 'transparent'; });
      btn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        var current = menuInfo;
        closeMenu();
        if (current) onClick(current);
      });
      return btn;
    }

    menuEl.appendChild(makeItem('Arka Planda Sekmeye Ekle', 'Orta Tık', function (info) { openInTab(info, true); }));
    menuEl.appendChild(makeItem('Yeni Sekmede Aç ve Geç', 'Ctrl+Shift', function (info) { openInTab(info, false); }));
    menuEl.appendChild(makeItem('Bağlantıyı Kopyala', '', function (info) {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(info.url).catch(function () {});
      }
      showToast('Bağlantı kopyalandı');
    }));
    document.body.appendChild(menuEl);
    return menuEl;
  }

  document.addEventListener('contextmenu', function (e) {
    var info = extractLinkInfo(e.target);
    if (!info) { closeMenu(); return; }
    var m = ensureMenu();
    if (!m) return;
    e.preventDefault();
    e.stopPropagation();
    menuInfo = info;
    m.style.display = 'block';
    var x = Math.min(e.clientX, window.innerWidth - 236);
    var y = Math.min(e.clientY, window.innerHeight - 130);
    m.style.left = Math.max(6, x) + 'px';
    m.style.top = Math.max(6, y) + 'px';
  }, true);

  document.addEventListener('mousedown', function (e) {
    if (menuEl && menuEl.style.display === 'block' && !menuEl.contains(e.target)) {
      closeMenu();
    }
  }, true);
  window.addEventListener('scroll', closeMenu, true);
  window.addEventListener('blur', closeMenu);

  // 3. YouTube Kucuk Resim Uzerine Hover '+ Sekme' Butonu
  var host = (location.hostname || '').toLowerCase();
  if (host.includes('youtube.com')) {
    var hoverBtn = null;
    var hoverCard = null;
    function ensureHoverBtn() {
      if (hoverBtn || !document.body) return hoverBtn;
      hoverBtn = document.createElement('button');
      hoverBtn.id = '__vx_yt_bgtab_btn';
      hoverBtn.type = 'button';
      hoverBtn.textContent = '+ Sekme';
      hoverBtn.title = 'Mevcut videoyu kesmeden arka planda yeni sekmeye ekle';
      hoverBtn.style.cssText = [
        'position:fixed', 'display:none', 'z-index:2147483646',
        'padding:4px 9px', 'border-radius:8px',
        'background:rgba(12,14,20,0.86)', 'color:#f5f5f7',
        'border:1px solid rgba(255,255,255,0.22)',
        'box-shadow:0 6px 18px rgba(0,0,0,0.45)',
        'backdrop-filter:blur(10px)', '-webkit-backdrop-filter:blur(10px)',
        'font:600 11px/1.2 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',
        'cursor:pointer', 'transition:background 0.14s ease, transform 0.14s ease'
      ].join(';');
      hoverBtn.addEventListener('mouseenter', function () {
        hoverBtn.style.background = 'rgba(10,132,255,0.92)';
        hoverBtn.style.transform = 'scale(1.04)';
      });
      hoverBtn.addEventListener('mouseleave', function () {
        hoverBtn.style.background = 'rgba(12,14,20,0.86)';
        hoverBtn.style.transform = 'scale(1)';
      });
      hoverBtn.addEventListener('click', function (ev) {
        ev.preventDefault();
        ev.stopPropagation();
        ev.stopImmediatePropagation();
        if (hoverCard) {
          var info = extractLinkInfo(hoverCard);
          if (info) openInTab(info, true);
        }
      });
      document.body.appendChild(hoverBtn);
      return hoverBtn;
    }

    document.addEventListener('mousemove', function (e) {
      var btn = ensureHoverBtn();
      if (!btn) return;
      if (e.target === btn) return;
      var thumb = e.target && e.target.closest ? e.target.closest('ytd-thumbnail, yt-thumbnail-view-model, a#thumbnail') : null;
      if (!thumb) {
        btn.style.display = 'none';
        hoverCard = null;
        return;
      }
      var card = thumb.closest('ytd-rich-item-renderer, ytd-compact-video-renderer, ytd-video-renderer, ytd-grid-video-renderer, yt-lockup-view-model') || thumb;
      var info = extractLinkInfo(card);
      if (!info || !info.url.includes('/watch') && !info.url.includes('/shorts/')) {
        btn.style.display = 'none';
        hoverCard = null;
        return;
      }
      var r = thumb.getBoundingClientRect();
      if (r.width < 90 || r.height < 50) {
        btn.style.display = 'none';
        hoverCard = null;
        return;
      }
      hoverCard = card;
      btn.style.display = 'block';
      btn.style.left = Math.max(6, r.left + 8) + 'px';
      btn.style.top = Math.max(6, r.top + 8) + 'px';
    }, { passive: true });
  }

  // 4. Zen Browser Tarzi Glance (Alt+Tik -> Hizli Onizleme)
  document.addEventListener('click', function (e) {
    if (!e.altKey || e.button !== 0) return;
    var info = extractLinkInfo(e.target);
    if (!info || !info.url) return;
    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();
    postVelox('velox:glance:' + JSON.stringify({ url: info.url, title: info.title || info.url }));
  }, true);

  // 5. Helium Sertlestirme & Genel Yayıncı Modu DOM Korumasi
  var prevUpdate = window.__VELOX_UPDATE_PREFS__;
  function syncGlobalFeatures() {
    var cfg = window.__KICKYT_CFG__ || {};
    var root = document.documentElement;
    if (!root) return;
    // Genel sitede Yayinci Modu hassas DOM sansuru
    var wantBlur = !!cfg.streamerMode && (cfg.streamerBlurDom !== false);
    var st = document.getElementById('__vx_global_streamer_css');
    if (wantBlur && !st) {
      st = document.createElement('style');
      st.id = '__vx_global_streamer_css';
      st.textContent = [
        'html.vx-global-streamer input[type="email"],',
        'html.vx-global-streamer input[type="password"],',
        'html.vx-global-streamer [data-email],',
        'html.vx-global-streamer img.gb_O,',
        'html.vx-global-streamer a.gb_A,',
        'html.vx-global-streamer [aria-label*="@"] {',
        '  filter: blur(8px) !important;',
        '}'
      ].join('\n');
      (document.head || root).appendChild(st);
    }
    root.classList.toggle('vx-global-streamer', wantBlur);

    // Helium Hardening: no-referrer meta + tracking link temizligi
    if (cfg.heliumHardening && !document.getElementById('__vx_helium_ref')) {
      var m = document.createElement('meta');
      m.id = '__vx_helium_ref';
      m.name = 'referrer';
      m.content = 'no-referrer';
      (document.head || root).appendChild(m);
    }
  }
  window.__VELOX_UPDATE_PREFS__ = function (nextCfg) {
    if (typeof prevUpdate === 'function') prevUpdate(nextCfg);
    else if (nextCfg && typeof nextCfg === 'object') {
      window.__KICKYT_CFG__ = Object.assign(window.__KICKYT_CFG__ || {}, nextCfg);
    }
    syncGlobalFeatures();
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', syncGlobalFeatures);
  } else {
    syncGlobalFeatures();
  }
})();
