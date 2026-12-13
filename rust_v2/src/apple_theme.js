(function () {
    'use strict';
    if (window.__KICKYT_APPLE_INIT__) return;
    window.__KICKYT_APPLE_INIT__ = true;

    var host = (location.hostname || '').toLowerCase();
    var isYT = host.includes('youtube.com') || host === 'youtu.be';
    var isKick = host.includes('kick.com');

    var GLOBAL_CSS = [
        '@keyframes macPopIn {',
        '  0% { opacity: 0; transform: scale(0.96) translateY(-4px); }',
        '  100% { opacity: 1; transform: scale(1) translateY(0); }',
        '}',
        'html.kickyt-apple-global, html.kickyt-apple-global body {',
        '  -webkit-font-smoothing: antialiased;',
        '  text-rendering: optimizeLegibility;',
        '}',
        'html.kickyt-apple-global ::-webkit-scrollbar { width: 6px; height: 6px; }',
        'html.kickyt-apple-global ::-webkit-scrollbar-track { background: transparent; }',
        'html.kickyt-apple-global ::-webkit-scrollbar-thumb { background: rgba(128,128,138,0.34); border-radius: 999px; }',
        'html.kickyt-apple-global ::-webkit-scrollbar-thumb:hover { background: rgba(128,128,138,0.56); }',
        'html.kickyt-apple-global input:not([type="checkbox"]):not([type="radio"]):not([type="range"]):focus,',
        'html.kickyt-apple-global textarea:focus,',
        'html.kickyt-apple-global select:focus {',
        '  outline: none !important;',
        '  box-shadow: 0 0 0 3px rgba(10,132,255,0.28) !important;',
        '  transition: box-shadow 0.16s ease, border-color 0.16s ease !important;',
        '}',
        'html.kickyt-apple-global dialog,',
        'html.kickyt-apple-global [role="dialog"],',
        'html.kickyt-apple-global [role="menu"],',
        'html.kickyt-apple-global [role="listbox"] {',
        '  backdrop-filter: saturate(180%) blur(18px) !important;',
        '  -webkit-backdrop-filter: saturate(180%) blur(18px) !important;',
        '  border-radius: 14px !important;',
        '  animation: macPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1);',
        '}',
        'html.kickyt-apple-global header,',
        'html.kickyt-apple-global nav {',
        '  backdrop-filter: saturate(160%) blur(14px);',
        '  -webkit-backdrop-filter: saturate(160%) blur(14px);',
        '}',
        'html.kickyt-apple-global video {',
        '  border-radius: 12px;',
        '}',
        'html.kickyt-apple-global button,',
        'html.kickyt-apple-global [role="button"] {',
        '  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.14s ease;',
        '}',
        'html.kickyt-apple-global button:active,',
        'html.kickyt-apple-global [role="button"]:active {',
        '  transform: scale(0.98);',
        '}'
    ].join('\n');

    var CSS = [
        /* ===== MACOS SEQUOIA GENEL TEMEL & SF PRO TİPOGRAFİ ===== */
        '@keyframes macPopIn {',
        '  0% { opacity: 0; transform: scale(0.96) translateY(-4px); }',
        '  100% { opacity: 1; transform: scale(1) translateY(0); }',
        '}',
        'html.kickyt-apple, html.kickyt-apple body {',
        '  font-family: "SF Pro Text", "SF Pro Display", -apple-system, BlinkMacSystemFont, "Segoe UI Variable Text", "Segoe UI Variable Display", "Segoe UI", sans-serif !important;',
        '  -webkit-font-smoothing: antialiased;',
        '  text-rendering: optimizeLegibility;',
        '  background-color: #0b0d13 !important;',
        '  color: #f5f5f7 !important;',
        '  color-scheme: dark;',
        '}',
        'html.kickyt-apple h1, html.kickyt-apple h2, html.kickyt-apple h3, html.kickyt-apple #video-title, html.kickyt-apple ytd-comments-header-renderer #count {',
        '  font-family: "SF Pro Display", -apple-system, "Segoe UI Variable Display", "Segoe UI", sans-serif !important;',
        '  font-weight: 600 !important;',
        '  letter-spacing: -0.018em !important;',
        '  color: #f5f5f7 !important;',
        '}',
        'html.kickyt-apple #metadata-line, html.kickyt-apple .ytd-video-meta-block, html.kickyt-apple time, html.kickyt-apple .published-time-text a {',
        '  color: #98989d !important;',
        '  font-variant-numeric: tabular-nums !important;',
        '}',
        'html.kickyt-apple #content-text, html.kickyt-apple ytd-comment-view-model #content-text {',
        '  color: #e5e5ea !important;',
        '  line-height: 1.5 !important;',
        '}',
        'html.kickyt-apple ::-webkit-scrollbar { width: 6px; height: 6px; }',
        'html.kickyt-apple ::-webkit-scrollbar-track { background: transparent; }',
        'html.kickyt-apple ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.2); border-radius: 999px; }',
        'html.kickyt-apple ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.38); }',

        /* =========================================================
           YOUTUBE -> HİZA BOZMAYAN TAM MACOS UYGULAMA DENEYİMİ
           ========================================================= */
        'html.kickyt-apple ytd-app, html.kickyt-apple #page-manager, html.kickyt-apple ytd-browse, html.kickyt-apple ytd-watch-flexy, html.kickyt-apple ytd-search {',
        '  background: #0b0d13 !important;',
        '}',
        'html.kickyt-apple ytd-masthead, html.kickyt-apple #masthead-container.ytd-app {',
        '  background: rgba(22, 24, 32, 0.94) !important;',
        '  border-bottom: 1px solid rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple #search-form #container,',
        'html.kickyt-apple yt-searchbox .ytSearchboxComponentInputBox {',
        '  border-radius: 10px !important;',
        '  background: rgba(0,0,0,0.38) !important;',
        '  border: 1px solid rgba(255,255,255,0.14) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,0.06) !important;',
        '  transition: border-color 0.16s ease, box-shadow 0.16s ease !important;',
        '}',
        'html.kickyt-apple #search-form #container:focus-within,',
        'html.kickyt-apple yt-searchbox .ytSearchboxComponentInputBox:focus-within {',
        '  border-color: #0a84ff !important;',
        '  box-shadow: 0 0 0 3px rgba(10,132,255,0.32) !important;',
        '}',
        'html.kickyt-apple #search-icon-legacy, html.kickyt-apple yt-searchbox .ytSearchboxComponentSearchButton {',
        '  border-radius: 10px !important;',
        '  background: rgba(255,255,255,0.1) !important;',
        '  border: 1px solid rgba(255,255,255,0.12) !important;',
        '  margin-left: 6px !important;',
        '  transition: background-color 0.15s ease, transform 0.15s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple .sbdd_b, html.kickyt-apple .ytSearchboxComponentSuggestionsContainer {',
        '  background: #191c26 !important;',
        '  border: 1px solid rgba(255,255,255,0.14) !important;',
        '  border-radius: 14px !important;',
        '  box-shadow: 0 16px 40px rgba(0,0,0,0.65) !important;',
        '  overflow: hidden !important;',
        '  animation: macPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple #guide-content, html.kickyt-apple ytd-mini-guide-renderer, html.kickyt-apple tp-yt-app-drawer #contentContainer {',
        '  background: #11141d !important;',
        '  border-right: 1px solid rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple ytd-guide-entry-renderer, html.kickyt-apple ytd-mini-guide-entry-renderer {',
        '  border-radius: 10px !important;',
        '  margin: 2px 8px !important;',
        '  transition: background-color 0.15s ease, transform 0.15s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple ytd-guide-entry-renderer:active, html.kickyt-apple ytd-mini-guide-entry-renderer:active {',
        '  transform: scale(0.97) !important;',
        '}',
        'html.kickyt-apple ytd-guide-entry-renderer[active] {',
        '  background: #0a84ff !important;',
        '}',
        'html.kickyt-apple ytd-guide-entry-renderer[active] yt-formatted-string,',
        'html.kickyt-apple ytd-guide-entry-renderer[active] yt-icon {',
        '  color: #ffffff !important;',
        '  font-weight: 600 !important;',
        '}',
        'html.kickyt-apple ytd-multi-page-menu-renderer,',
        'html.kickyt-apple ytd-menu-popup-renderer,',
        'html.kickyt-apple tp-yt-paper-dialog,',
        'html.kickyt-apple yt-dialog-view-model,',
        'html.kickyt-apple ytd-popup-container tp-yt-iron-dropdown #contentWrapper {',
        '  background: #1a1d27 !important;',
        '  border: 1px solid rgba(255,255,255,0.15) !important;',
        '  border-radius: 16px !important;',
        '  box-shadow: 0 20px 50px rgba(0,0,0,0.7) !important;',
        '  overflow: hidden !important;',
        '  animation: macPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple ytd-menu-service-item-renderer,',
        'html.kickyt-apple ytd-menu-navigation-item-renderer,',
        'html.kickyt-apple ytd-compact-link-renderer,',
        'html.kickyt-apple ytd-toggle-theme-compact-link-renderer,',
        'html.kickyt-apple tp-yt-paper-item {',
        '  border-radius: 8px !important;',
        '  margin: 2px 6px !important;',
        '  transition: background-color 0.14s ease !important;',
        '}',
        'html.kickyt-apple ytd-menu-service-item-renderer:hover,',
        'html.kickyt-apple ytd-compact-link-renderer:hover,',
        'html.kickyt-apple tp-yt-paper-item:hover {',
        '  background: rgba(10,132,255,0.22) !important;',
        '}',
        'html.kickyt-apple ytd-settings-options-renderer,',
        'html.kickyt-apple ytd-settings-sidebar-renderer,',
        'html.kickyt-apple ytd-page-header-renderer {',
        '  background: rgba(255,255,255,0.03) !important;',
        '  border: 1px solid rgba(255,255,255,0.08) !important;',
        '  border-radius: 16px !important;',
        '  box-sizing: border-box !important;',
        '}',
        'html.kickyt-apple ytd-settings-switch-renderer {',
        '  background: rgba(255,255,255,0.03) !important;',
        '  border: 1px solid rgba(255,255,255,0.07) !important;',
        '  border-radius: 12px !important;',
        '  margin-bottom: 8px !important;',
        '  box-sizing: border-box !important;',
        '}',
        'html.kickyt-apple ytd-feed-filter-chip-bar-renderer #chips-wrapper {',
        '  background: rgba(17, 20, 29, 0.96) !important;',
        '  border-bottom: 1px solid rgba(255,255,255,0.08) !important;',
        '}',
        'html.kickyt-apple ytd-chip-cloud-chip-renderer {',
        '  border-radius: 9px !important;',
        '  background: rgba(255,255,255,0.08) !important;',
        '  border: 1px solid rgba(255,255,255,0.1) !important;',
        '  transition: transform 0.15s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.15s ease !important;',
        '}',
        'html.kickyt-apple ytd-chip-cloud-chip-renderer:active {',
        '  transform: scale(0.95) !important;',
        '}',
        'html.kickyt-apple ytd-chip-cloud-chip-renderer[selected] {',
        '  background: #f5f5f7 !important;',
        '  color: #0b0d13 !important;',
        '  font-weight: 600 !important;',
        '}',
        'html.kickyt-apple ytd-rich-item-renderer #content {',
        '  background: linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.015) 100%) !important;',
        '  border: 1px solid rgba(255,255,255,0.09) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,0.08) !important;',
        '  border-radius: 16px !important;',
        '  box-sizing: border-box !important;',
        '  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease, box-shadow 0.22s ease !important;',
        '}',
        'html.kickyt-apple ytd-video-renderer,',
        'html.kickyt-apple ytd-channel-renderer,',
        'html.kickyt-apple ytd-playlist-renderer {',
        '  background: linear-gradient(180deg, rgba(255,255,255,0.045) 0%, rgba(255,255,255,0.015) 100%) !important;',
        '  border: 1px solid rgba(255,255,255,0.09) !important;',
        '  border-radius: 16px !important;',
        '  padding: 10px !important;',
        '  margin-bottom: 12px !important;',
        '  box-sizing: border-box !important;',
        '  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease !important;',
        '}',
        'html.kickyt-apple ytd-rich-item-renderer #content:hover,',
        'html.kickyt-apple ytd-video-renderer:hover,',
        'html.kickyt-apple ytd-channel-renderer:hover {',
        '  border-color: rgba(10,132,255,0.58) !important;',
        '  box-shadow: 0 12px 28px rgba(0,0,0,0.35), inset 0 1px 0 rgba(255,255,255,0.12) !important;',
        '  transform: translateY(-3px) !important;',
        '}',
        'html.kickyt-apple ytd-rich-item-renderer #thumbnail,',
        'html.kickyt-apple ytd-thumbnail img,',
        'html.kickyt-apple .yt-thumbnail-view-model {',
        '  border-radius: 12px !important;',
        '  overflow: hidden !important;',
        '  transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple ytd-rich-item-renderer #content:hover ytd-thumbnail img {',
        '  transform: scale(1.025) !important;',
        '}',
        'html.kickyt-apple #movie_player {',
        '  border-radius: 18px !important;',
        '  overflow: hidden !important;',
        '  border: 1px solid rgba(255,255,255,0.12) !important;',
        '}',
        'html.kickyt-apple ytd-watch-metadata #above-the-fold #title {',
        '  margin-bottom: 6px !important;',
        '}',
        'html.kickyt-apple ytd-watch-metadata #above-the-fold #top-row {',
        '  box-sizing: border-box !important;',
        '  padding: 6px 0 !important;',
        '  background: transparent !important;',
        '  border: none !important;',
        '}',
        'html.kickyt-apple ytd-watch-metadata #description {',
        '  background: rgba(255,255,255,0.045) !important;',
        '  border: 1px solid rgba(255,255,255,0.09) !important;',
        '  border-radius: 16px !important;',
        '  box-sizing: border-box !important;',
        '  transition: background-color 0.16s ease, border-color 0.16s ease !important;',
        '}',
        'html.kickyt-apple ytd-watch-metadata #description:hover {',
        '  background: rgba(255,255,255,0.065) !important;',
        '  border-color: rgba(255,255,255,0.15) !important;',
        '}',
        'html.kickyt-apple ytd-compact-video-renderer, html.kickyt-apple yt-lockup-view-model {',
        '  background: rgba(255,255,255,0.03) !important;',
        '  border: 1px solid rgba(255,255,255,0.07) !important;',
        '  border-radius: 14px !important;',
        '  margin-bottom: 8px !important;',
        '  box-sizing: border-box !important;',
        '  transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.16s ease !important;',
        '}',
        'html.kickyt-apple ytd-compact-video-renderer:hover, html.kickyt-apple yt-lockup-view-model:hover {',
        '  border-color: rgba(10,132,255,0.45) !important;',
        '  transform: translateX(2px) !important;',
        '}',
        'html.kickyt-apple ytd-comments-header-renderer {',
        '  background: rgba(255,255,255,0.04) !important;',
        '  border: 1px solid rgba(255,255,255,0.09) !important;',
        '  border-radius: 16px !important;',
        '  padding: 14px 16px !important;',
        '  margin-bottom: 14px !important;',
        '  box-sizing: border-box !important;',
        '}',
        'html.kickyt-apple ytd-comment-simplebox-renderer {',
        '  background: rgba(0,0,0,0.32) !important;',
        '  border: 1px solid rgba(255,255,255,0.12) !important;',
        '  border-radius: 14px !important;',
        '  padding: 10px 12px !important;',
        '  box-sizing: border-box !important;',
        '}',
        'html.kickyt-apple ytd-comment-thread-renderer {',
        '  background: rgba(255,255,255,0.028) !important;',
        '  border: 1px solid rgba(255,255,255,0.075) !important;',
        '  border-radius: 16px !important;',
        '  padding: 12px 14px !important;',
        '  margin-bottom: 10px !important;',
        '  box-sizing: border-box !important;',
        '  transition: border-color 0.16s ease, background-color 0.16s ease !important;',
        '}',
        'html.kickyt-apple ytd-comment-thread-renderer:hover {',
        '  border-color: rgba(255,255,255,0.16) !important;',
        '  background: rgba(255,255,255,0.04) !important;',
        '}',
        'html.kickyt-apple ytd-comment-replies-renderer {',
        '  margin-top: 8px !important;',
        '  padding-left: 10px !important;',
        '  border-left: 2px solid rgba(10,132,255,0.38) !important;',
        '}',

        /* =========================================================
           KICK -> HİZA BOZMAYAN TAM MACOS UYGULAMA DENEYİMİ
           ========================================================= */
        'html.kickyt-apple main, html.kickyt-apple #main-container {',
        '  background: #0b0d13 !important;',
        '}',
        'html.kickyt-apple nav, html.kickyt-apple header {',
        '  background: rgba(22, 24, 32, 0.94) !important;',
        '  border-bottom: 1px solid rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple aside {',
        '  background: #11141d !important;',
        '  border-right: 1px solid rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple aside a {',
        '  border-radius: 10px !important;',
        '  transition: background-color 0.15s ease, transform 0.15s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple aside a:hover {',
        '  background: rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple aside a:active {',
        '  transform: scale(0.97) !important;',
        '}',
        'html.kickyt-apple input[type="search"],',
        'html.kickyt-apple input[type="text"],',
        'html.kickyt-apple input[placeholder*="Ara"],',
        'html.kickyt-apple input[placeholder*="Search"],',
        'html.kickyt-apple textarea {',
        '  border-radius: 10px !important;',
        '  background: rgba(0,0,0,0.36) !important;',
        '  border: 1px solid rgba(255,255,255,0.14) !important;',
        '}',
        'html.kickyt-apple input:focus, html.kickyt-apple textarea:focus {',
        '  border-color: #0a84ff !important;',
        '  box-shadow: 0 0 0 3px rgba(10,132,255,0.3) !important;',
        '}',
        'html.kickyt-apple [role="dialog"],',
        'html.kickyt-apple [role="menu"],',
        'html.kickyt-apple [role="listbox"],',
        'html.kickyt-apple [data-radix-popper-content-wrapper] > div {',
        '  background: #1a1d27 !important;',
        '  border: 1px solid rgba(255,255,255,0.15) !important;',
        '  border-radius: 16px !important;',
        '  box-shadow: 0 18px 48px rgba(0,0,0,0.7) !important;',
        '  animation: macPopIn 0.16s cubic-bezier(0.22, 1, 0.36, 1) !important;',
        '}',
        'html.kickyt-apple [role="menuitem"], html.kickyt-apple [role="option"] {',
        '  border-radius: 8px !important;',
        '}',
        'html.kickyt-apple [role="menuitem"]:hover, html.kickyt-apple [role="option"]:hover {',
        '  background: rgba(10,132,255,0.22) !important;',
        '}',
        'html.kickyt-apple [role="tab"] {',
        '  border-radius: 9px !important;',
        '}',
        'html.kickyt-apple main .group\\/card,',
        'html.kickyt-apple main [class*="card"] {',
        '  background: linear-gradient(180deg, rgba(255,255,255,0.05) 0%, rgba(255,255,255,0.015) 100%) !important;',
        '  border: 1px solid rgba(255,255,255,0.09) !important;',
        '  box-shadow: inset 0 1px 0 rgba(255,255,255,0.09) !important;',
        '  border-radius: 16px !important;',
        '  box-sizing: border-box !important;',
        '  transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.18s ease !important;',
        '}',
        'html.kickyt-apple main .group\\/card:hover {',
        '  border-color: rgba(48,209,88,0.58) !important;',
        '  transform: translateY(-3px) !important;',
        '}',
        'html.kickyt-apple main a img {',
        '  border-radius: 12px !important;',
        '}',
        'html.kickyt-apple #channel-chatroom {',
        '  background: #11141d !important;',
        '  border-left: 1px solid rgba(255,255,255,0.09) !important;',
        '}',
        'html.kickyt-apple #channel-chatroom [data-testid="chat-input"],',
        'html.kickyt-apple #channel-chatroom [contenteditable="true"] {',
        '  border-radius: 12px !important;',
        '  background: rgba(0,0,0,0.35) !important;',
        '  border: 1px solid rgba(255,255,255,0.14) !important;',
        '}'
    ].join('\n');

    function applyAppleStyle(enabled) {
        var root = document.documentElement;
        if (!root) return;
        var cfg = window.__KICKYT_CFG__ || {};
        var isLight = !!cfg.lightTheme;
        var wantGlobal = !!enabled;
        var wantMediaDark = !!enabled && !isLight && (isYT || isKick);

        var stGlobal = document.getElementById('kickyt-apple-global-style');
        if (wantGlobal && !stGlobal) {
            stGlobal = document.createElement('style');
            stGlobal.id = 'kickyt-apple-global-style';
            stGlobal.textContent = GLOBAL_CSS;
            (document.head || root).appendChild(stGlobal);
        }
        root.classList.toggle('kickyt-apple-global', wantGlobal);

        var st = document.getElementById('kickyt-apple-style');
        if (wantMediaDark && !st) {
            st = document.createElement('style');
            st.id = 'kickyt-apple-style';
            st.textContent = CSS;
            (document.head || root).appendChild(st);
        }
        root.classList.toggle('kickyt-apple', wantMediaDark);
        if (isYT) {
            if (isLight) {
                root.removeAttribute('dark');
                root.style.colorScheme = 'light';
                var fd = document.getElementById('__vx_force_dark_style');
                if (fd) fd.remove();
            } else if (wantMediaDark) {
                root.setAttribute('dark', '');
                root.style.colorScheme = 'dark';
            }
        }
    }

    window.__KICKYT_SET_APPLE__ = applyAppleStyle;
    window.__VELOX_SYNC_THEME__ = function (isLight) {
        var cfg = window.__KICKYT_CFG__ = window.__KICKYT_CFG__ || {};
        cfg.lightTheme = !!isLight;
        applyAppleStyle(cfg.apple !== false);
    };
    var enabled = !(window.__KICKYT_CFG__ && window.__KICKYT_CFG__.apple === false);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', function () { applyAppleStyle(enabled); });
    } else {
        applyAppleStyle(enabled);
    }
})();

/* ===== VELOX YAYINCI MODU (STREAMER MODE) — TÜM SİTELERDE HASSAS VERİ KALKANI ===== */
(function () {
    'use strict';
    if (window.__VELOX_STREAMER_INIT__) return;
    window.__VELOX_STREAMER_INIT__ = true;

    var STREAMER_CSS = [
        'html.velox-streamer-blur input[type="email"],',
        'html.velox-streamer-blur input[autocomplete*="email"],',
        'html.velox-streamer-blur input[name*="mail" i],',
        'html.velox-streamer-blur input[name*="otp" i],',
        'html.velox-streamer-blur input[name*="token" i],',
        'html.velox-streamer-blur [data-email],',
        'html.velox-streamer-blur [data-identifier],',
        'html.velox-streamer-blur a[aria-label*="@"],',
        'html.velox-streamer-blur [aria-label*="Google Hesab" i],',
        'html.velox-streamer-blur [aria-label*="Google Account" i],',
        'html.velox-streamer-blur tr.zA .y6,',
        'html.velox-streamer-blur tr.zA .yW,',
        'html.velox-streamer-blur #email,',
        'html.velox-streamer-blur #account-name,',
        'html.velox-streamer-blur #channel-handle {',
        '  filter: blur(7px) !important;',
        '  transition: filter 0.15s ease !important;',
        '}',
        'html.velox-streamer-blur input[type="password"] {',
        '  -webkit-text-security: disc !important;',
        '}'
    ].join('\n');

    function syncStreamerDom() {
        var root = document.documentElement;
        if (!root) return;
        var cfg = window.__KICKYT_CFG__ || {};
        var on = !!cfg.streamerMode && (cfg.streamerBlurDom !== false);
        var st = document.getElementById('velox-streamer-style');
        if (on && !st) {
            st = document.createElement('style');
            st.id = 'velox-streamer-style';
            st.textContent = STREAMER_CSS;
            (document.head || root).appendChild(st);
        }
        root.classList.toggle('velox-streamer-blur', on);
    }

    var origUpdate = window.__VELOX_UPDATE_PREFS__;
    window.__VELOX_UPDATE_PREFS__ = function (nextCfg) {
        if (typeof origUpdate === 'function') origUpdate(nextCfg);
        else if (nextCfg && typeof nextCfg === 'object') {
            window.__KICKYT_CFG__ = Object.assign(window.__KICKYT_CFG__ || {}, nextCfg);
        }
        var c = window.__KICKYT_CFG__ || {};
        if (typeof window.__VELOX_SYNC_THEME__ === 'function') {
            window.__VELOX_SYNC_THEME__(!!c.lightTheme);
        }
        syncStreamerDom();
    };

    function isSensitiveField(el) {
        if (!el || el.nodeType !== 1) return false;
        var tag = (el.tagName || '').toLowerCase();
        if (tag !== 'input' && tag !== 'textarea') return false;
        var t = (el.type || '').toLowerCase();
        var ac = (el.getAttribute('autocomplete') || '').toLowerCase();
        var nm = (el.name || el.id || '').toLowerCase();
        return t === 'password' || t === 'email' ||
            ac.indexOf('password') !== -1 || ac.indexOf('one-time-code') !== -1 || ac.indexOf('email') !== -1 ||
            nm.indexOf('pass') !== -1 || nm.indexOf('sifre') !== -1 || nm.indexOf('otp') !== -1;
    }

    var blurTimer = null;
    function postMsg(msg) {
        try {
            if (window.chrome && window.chrome.webview) {
                window.chrome.webview.postMessage(msg);
            }
        } catch (e) {}
    }

    document.addEventListener('focusin', function (e) {
        var cfg = window.__KICKYT_CFG__ || {};
        if (!cfg.streamerMode) return;
        if (isSensitiveField(e.target)) {
            if (blurTimer) { clearTimeout(blurTimer); blurTimer = null; }
            postMsg('velox:sensitive_focus');
        }
    }, true);

    document.addEventListener('focusout', function (e) {
        if (isSensitiveField(e.target)) {
            if (blurTimer) clearTimeout(blurTimer);
            blurTimer = setTimeout(function () {
                var active = document.activeElement;
                if (!isSensitiveField(active)) {
                    postMsg('velox:sensitive_blur');
                }
            }, 250);
        }
    }, true);

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', syncStreamerDom);
    } else {
        syncStreamerDom();
    }
})();

/* ===== VELOX TAKIM & GOL RADARI — AÇIK SPOR SEKMESİNDE YEREL SKOR İZLEYİCİ ===== */
(function () {
    'use strict';
    if (window.__VELOX_SPORT_INIT__) return;
    window.__VELOX_SPORT_INIT__ = true;

    var lastScores = {};
    var scoreRe = /(\b\d{1,2}\s*[-:]\s*\d{1,2}\b|\bGOL\b|\bGOAL\b)/i;

    function checkSportTitle() {
        var cfg = window.__KICKYT_CFG__ || {};
        var list = Array.isArray(cfg.sportWatchlist) ? cfg.sportWatchlist : [];
        if (!list.length) return;
        var title = (document.title || '').trim();
        if (!title) return;
        var lowerTitle = title.toLowerCase();
        var m = title.match(scoreRe);
        if (!m) return;
        var scoreSig = m[1].replace(/\s+/g, '');

        for (var i = 0; i < list.length; i++) {
            var item = list[i] || {};
            var team = (item.Team || item.team || '').trim();
            if (!team) continue;
            if (lowerTitle.indexOf(team.toLowerCase()) !== -1) {
                var prev = lastScores[team];
                if (prev === undefined) {
                    lastScores[team] = scoreSig;
                } else if (prev !== scoreSig) {
                    lastScores[team] = scoreSig;
                    try {
                        if (window.chrome && window.chrome.webview) {
                            window.chrome.webview.postMessage('velox:sport_goal:' + JSON.stringify({
                                team: team,
                                matchUrl: item.MatchUrl || item.matchUrl || location.href,
                                title: title
                            }));
                        }
                    } catch (e) {}
                }
            }
        }
    }

    setInterval(checkSportTitle, 3000);
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', checkSportTitle);
    } else {
        checkSportTitle();
    }
})();
