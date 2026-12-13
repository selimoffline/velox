(function () {
    'use strict';
    if (window.__KICKYT_INJECTED__) return;
    window.__KICKYT_INJECTED__ = true;

    var prev = window.__KICKYT_CFG__ || {};
    window.__KICKYT_CFG__ = {
        quality: prev.quality || 'max',
        turbo: prev.turbo !== false,
        apple: prev.apple !== false,
        audioOnly: !!prev.audioOnly,
        clarity: !!prev.clarity,
        font: prev.font || 'system',
        accent: prev.accent || '#0a84ff',
        ytCinema: !!prev.ytCinema,
        ytShorts: !!prev.ytShorts,
        ytComments: !!prev.ytComments,
        ytRate: prev.ytRate || '1.0',
        forceDark: !!prev.forceDark,
        nightLight: !!prev.nightLight
    };

    var host = (location.hostname || '').toLowerCase();
    var isYT = host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtu.be';
    var isKick = host === 'kick.com' || host.endsWith('.kick.com');

    var QUALITY_ORDER = ['highres', 'hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small', 'tiny'];
    var lastYtKey = '';

    var TURBO_CSS = [
        'html.kickyt-turbo #cinematics,',
        'html.kickyt-turbo #cinematics-container,',
        'html.kickyt-turbo .ytp-ambient-mode-canvas,',
        'html.kickyt-turbo #masthead-ad,',
        'html.kickyt-turbo ytd-ad-slot-renderer,',
        'html.kickyt-turbo ytd-in-feed-ad-layout-renderer,',
        'html.kickyt-turbo ytd-promoted-sparkles-web-renderer,',
        'html.kickyt-turbo ytd-banner-promo-renderer,',
        'html.kickyt-turbo ytd-mealbar-promo-renderer { display: none !important; }',
        'html.kickyt-turbo #chatroom-messages *,',
        'html.kickyt-turbo [data-chat-entry] {',
        '  backdrop-filter: none !important;',
        '  -webkit-backdrop-filter: none !important;',
        '  box-shadow: none !important;',
        '}',
        'html.kickyt-audio-only video { opacity: 0.01 !important; }',
        'html.kickyt-audio-only video:picture-in-picture { opacity: 1 !important; visibility: visible !important; display: block !important; }',
        'html.velox-clarity video { filter: contrast(1.06) saturate(1.05) brightness(1.01) !important; }',
        'html.velox-yt-cinema #masthead-container, html.velox-yt-cinema #secondary, html.velox-yt-cinema #below { display: none !important; }',
        'html.velox-yt-cinema ytd-watch-flexy[theater] #player-full-bleed-container, html.velox-yt-cinema ytd-watch-flexy #player-theater-container { position: fixed !important; inset: 0 !important; width: 100vw !important; height: 100vh !important; max-height: 100vh !important; z-index: 9999 !important; background: #000 !important; }',
        'html.velox-yt-shorts ytd-rich-shelf-renderer[is-shorts], html.velox-yt-shorts ytd-reel-shelf-renderer, html.velox-yt-shorts ytm-reel-shelf-renderer, html.velox-yt-shorts a[title="Shorts"] { display: none !important; }',
        'html.velox-yt-comments #comments { display: none !important; }',
        'html.velox-force-dark { filter: invert(0.92) hue-rotate(180deg) !important; background: #111 !important; }',
        'html.velox-force-dark img, html.velox-force-dark video, html.velox-force-dark picture, html.velox-force-dark canvas { filter: invert(1) hue-rotate(180deg) !important; }',
        'html.velox-night-light { filter: sepia(0.24) brightness(0.96) !important; }',
        'html.velox-force-dark.velox-night-light { filter: invert(0.92) hue-rotate(180deg) sepia(0.22) brightness(0.96) !important; }',
        'html, body { cursor: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'24\' height=\'24\' viewBox=\'0 0 24 24\'%3E%3Cpath d=\'M4 2L19 13.5L12.5 14.5L15.5 21L12.8 22.2L9.8 15.7L5 19.5Z\' fill=\'%2353fc18\' stroke=\'%23051202\' stroke-width=\'1.8\' stroke-linejoin=\'round\'/%3E%3C/svg%3E") 4 2, auto !important; }',
        'a, button, [role="button"], select, summary, input[type="button"], input[type="submit"], input[type="checkbox"], label[for] { cursor: url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'24\' height=\'24\' viewBox=\'0 0 24 24\'%3E%3Cpath d=\'M4 2L19 13.5L12.5 14.5L15.5 21L12.8 22.2L9.8 15.7L5 19.5Z\' fill=\'%238aff63\' stroke=\'%23051202\' stroke-width=\'1.8\' stroke-linejoin=\'round\'/%3E%3Ccircle cx=\'18\' cy=\'18\' r=\'3.5\' fill=\'%2353fc18\' stroke=\'%23051202\' stroke-width=\'1.2\'/%3E%3C/svg%3E") 4 2, pointer !important; }'
    ].join('\n');

    var FONT_STACKS = {
        system: '',
        segoe: '"Segoe UI", system-ui, sans-serif',
        mono: '"JetBrains Mono", "Cascadia Code", Consolas, monospace',
        serif: '"Georgia", "Times New Roman", serif',
        rounded: '"SF Pro Rounded", "Nunito", "Segoe UI", sans-serif'
    };

    function applyFontPreference() {
        var target = document.head || document.documentElement;
        if (!target) return;
        var st = document.getElementById('velox-font-style');
        var stack = FONT_STACKS[window.__KICKYT_CFG__.font || 'system'] || '';
        if (!stack) {
            if (st) st.remove();
            return;
        }
        if (!st) {
            st = document.createElement('style');
            st.id = 'velox-font-style';
            target.appendChild(st);
        }
        st.textContent = 'body, p, span, a, h1, h2, h3, h4, input, button { font-family: ' + stack + ' !important; }';
    }

    function applyYtPlaybackRate() {
        if (!isYT) return;
        var r = parseFloat(window.__KICKYT_CFG__.ytRate || '1.0');
        if (!r || isNaN(r) || r < 0.5 || r > 2.5) r = 1.0;
        var vids = document.querySelectorAll('video');
        for (var i = 0; i < vids.length; i++) {
            try {
                if (Math.abs(vids[i].playbackRate - r) > 0.01) vids[i].playbackRate = r;
            } catch (e) { }
        }
    }

    function syncTurboDom() {
        var root = document.documentElement;
        if (!root) return;
        var cfg = window.__KICKYT_CFG__;
        root.classList.toggle('kickyt-turbo', !!cfg.turbo);
        root.classList.toggle('kickyt-audio-only', !!cfg.audioOnly);
        root.classList.toggle('velox-clarity', !!cfg.clarity);
        root.classList.toggle('velox-yt-cinema', isYT && !!cfg.ytCinema);
        root.classList.toggle('velox-yt-shorts', isYT && !!cfg.ytShorts);
        root.classList.toggle('velox-yt-comments', isYT && !!cfg.ytComments);
        root.classList.toggle('velox-force-dark', !!cfg.forceDark);
        root.classList.toggle('velox-night-light', !!cfg.nightLight);
        var target = document.head || root;
        if (target && !document.getElementById('kickyt-turbo-style')) {
            var s = document.createElement('style');
            s.id = 'kickyt-turbo-style';
            s.textContent = TURBO_CSS;
            target.appendChild(s);
        }
        applyFontPreference();
        applyYtPlaybackRate();
    }

    window.__VELOX_UPDATE_PREFS__ = function (nextCfg) {
        if (!nextCfg || typeof nextCfg !== 'object') return;
        var c = window.__KICKYT_CFG__;
        for (var k in nextCfg) {
            if (Object.prototype.hasOwnProperty.call(nextCfg, k)) c[k] = nextCfg[k];
        }
        syncTurboDom();
        if (isYT) applyYtQuality(true);
    };

    function chooseYtQuality(levels, target) {
        var clean = levels.filter(function (l) { return l && l !== 'auto'; });
        if (!clean.length) return null;
        if (target === 'max') return clean[0];
        var tRank = QUALITY_ORDER.indexOf(target);
        if (tRank === -1) return clean[0];
        for (var i = 0; i < clean.length; i++) {
            var r = QUALITY_ORDER.indexOf(clean[i]);
            if (r !== -1 && r >= tRank) return clean[i];
        }
        return clean[clean.length - 1];
    }

    function applyYtQuality(force) {
        if (!isYT) return;
        var q = window.__KICKYT_CFG__.audioOnly ? 'tiny' : (window.__KICKYT_CFG__.quality || 'max');
        if (q === 'auto') return;
        var key = (location.search || location.pathname) + '|' + q;
        if (!force && lastYtKey === key) return;

        var p = document.getElementById('movie_player');
        if (!p || typeof p.getAvailableQualityLevels !== 'function') return;
        var levels = p.getAvailableQualityLevels();
        if (!levels || !levels.length) return;
        var chosen = chooseYtQuality(levels, q);
        if (!chosen) return;
        try {
            if (typeof p.setPlaybackQualityRange === 'function') p.setPlaybackQualityRange(chosen, chosen);
            if (typeof p.setPlaybackQuality === 'function') p.setPlaybackQuality(chosen);
            lastYtKey = key;
        } catch (e) { }
    }

    window.__KICKYT_SET_AUDIO_ONLY__ = function (enabled) {
        window.__KICKYT_CFG__.audioOnly = !!enabled;
        if (document.documentElement) {
            document.documentElement.classList.toggle('kickyt-audio-only', !!enabled);
        }
        if (isYT) applyYtQuality(true);
    };

    window.__VELOX_SET_CLARITY__ = function (enabled) {
        window.__KICKYT_CFG__.clarity = !!enabled;
        if (document.documentElement) {
            document.documentElement.classList.toggle('velox-clarity', !!enabled);
        }
    };

    window.__KICKYT_TOGGLE_PIP__ = function () {
        try {
            if (document.pictureInPictureElement) {
                document.exitPictureInPicture().catch(function () { });
                return;
            }
            var vids = Array.prototype.slice.call(document.querySelectorAll('video'));
            var visibleVids = vids.filter(function (v) { return (v.videoWidth || 0) > 0 && (v.videoHeight || 0) > 0; });
            var pool = visibleVids.length ? visibleVids : vids;
            pool.sort(function (a, b) {
                return ((b.videoWidth || 0) * (b.videoHeight || 0)) - ((a.videoWidth || 0) * (a.videoHeight || 0));
            });
            var target = pool.find(function (v) { return v.readyState >= 2 && !v.paused; }) || pool.find(function (v) { return v.readyState >= 1; }) || pool[0];
            if (!target) return;
            if (document.documentElement && document.documentElement.classList.contains('kickyt-audio-only')) {
                document.documentElement.classList.remove('kickyt-audio-only');
                window.__KICKYT_CFG__.audioOnly = false;
            }
            target.disablePictureInPicture = false;
            target.removeAttribute('disablepictureinpicture');
            if (typeof target.requestPictureInPicture === 'function') {
                target.requestPictureInPicture().catch(function () { });
            }
        } catch (e) { }
    };

    document.addEventListener('enterpictureinpicture', function () {
        try {
            if (window.chrome && window.chrome.webview) {
                window.chrome.webview.postMessage('velox:pip_enter');
            }
        } catch (err) { }
    }, true);

    document.addEventListener('leavepictureinpicture', function (e) {
        var v = e && e.target;
        try {
            if (window.chrome && window.chrome.webview) {
                window.chrome.webview.postMessage('velox:pip_leave');
            }
        } catch (err) { }
        setTimeout(function () {
            if (!v || !v.paused) {
                try {
                    if (window.chrome && window.chrome.webview) {
                        window.chrome.webview.postMessage('velox:focus_tab');
                    }
                } catch (err) { }
            }
        }, 45);
    }, true);

    function trimKickChat() {
        if (!isKick || !window.__KICKYT_CFG__.turbo) return;
        var box = document.getElementById('chatroom-messages') || document.querySelector('[data-testid="chatroom-messages"]');
        if (!box) return;
        var list = box.firstElementChild || box;
        if (list.children && list.children.length > 60) {
            var excess = list.children.length - 60;
            for (var i = 0; i < excess; i++) {
                if (list.firstElementChild) list.firstElementChild.remove();
            }
        }
    }

    if (isKick) {
        var rewindLocked = false;
        var safeTime = 0;
        var userSeekingAt = 0;

        document.addEventListener('pointerdown', function (e) {
            if (e.target && e.target.closest && e.target.closest('button')) {
                var txt = (e.target.textContent || '').trim().toLowerCase();
                if (txt === 'live' || txt === 'canlı') {
                    rewindLocked = false;
                }
            }
            userSeekingAt = Date.now();
        }, true);

        document.addEventListener('keydown', function (e) {
            if (e.key === 'ArrowLeft' || e.key === 'j' || e.key === 'J') {
                userSeekingAt = Date.now();
            }
        }, true);

        document.addEventListener('seeking', function (e) {
            var v = e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            var end = (v.seekable && v.seekable.length) ? v.seekable.end(v.seekable.length - 1) : v.duration;
            if (!end || !isFinite(end)) return;
            var lag = end - v.currentTime;
            if (lag > 8) {
                rewindLocked = true;
                safeTime = v.currentTime;
            } else if (Date.now() - userSeekingAt < 1200 && lag < 5) {
                rewindLocked = false;
            }
        }, true);

        document.addEventListener('timeupdate', function (e) {
            var v = e.target;
            if (!v || v.tagName !== 'VIDEO') return;
            if (!rewindLocked) {
                safeTime = v.currentTime;
                return;
            }
            if (Date.now() - userSeekingAt > 1500 && v.currentTime - safeTime > 8) {
                try {
                    v.currentTime = safeTime;
                } catch (err) { }
            } else {
                safeTime = v.currentTime;
            }
        }, true);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', syncTurboDom, { once: true });
    } else {
        syncTurboDom();
    }

    if (isYT) {
        window.addEventListener('yt-navigate-finish', function () {
            lastYtKey = '';
            setTimeout(function () { applyYtQuality(true); applyYtPlaybackRate(); }, 400);
        });
        document.addEventListener('loadedmetadata', function () { applyYtQuality(false); applyYtPlaybackRate(); }, true);
        document.addEventListener('playing', function () { applyYtQuality(false); applyYtPlaybackRate(); }, true);
    }

    if (isKick) {
        setInterval(trimKickChat, 3000);
    }
})();
