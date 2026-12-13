#![windows_subsystem = "windows"]
#![recursion_limit = "256"]

mod config;
mod player;
mod sysmon;

use config::{app_dir, load_settings, save_settings, AppSettings, CustomSite, SportWatchItem};
use player::MpvRunner;
use serde::Deserialize;
use std::cell::RefCell;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::rc::Rc;
use std::sync::{Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};
use sysmon::CpuMonitor;

use webview2_com::Microsoft::Web::WebView2::Win32::{
    CreateCoreWebView2EnvironmentWithOptions, ICoreWebView2, ICoreWebView2Controller,
    ICoreWebView2Environment, ICoreWebView2EnvironmentOptions, ICoreWebView2_2, ICoreWebView2_3,
    ICoreWebView2_8, ICoreWebView2_13, ICoreWebView2_19,
    COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
    COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL, COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK,
    COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT,
};
use webview2_com::{
    CapturePreviewCompletedHandler, CreateCoreWebView2ControllerCompletedHandler,
    CreateCoreWebView2EnvironmentCompletedHandler, ExecuteScriptCompletedHandler,
    NavigationCompletedEventHandler, NavigationStartingEventHandler,
    NewWindowRequestedEventHandler, SourceChangedEventHandler, WebMessageReceivedEventHandler,
    ZoomFactorChangedEventHandler,
};
use windows::core::{w, Interface, HSTRING, PCWSTR, PWSTR};
use windows::Win32::Foundation::{HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows::core::BOOL;
use windows::Win32::Graphics::Dwm::{
    DwmSetWindowAttribute, DWMWA_USE_IMMERSIVE_DARK_MODE, DWMWA_WINDOW_CORNER_PREFERENCE,
    DWMWCP_ROUND,
};
use windows::Win32::Graphics::Gdi::{
    ClientToScreen, CreateSolidBrush, EnumDisplayMonitors, GetMonitorInfoW, MonitorFromWindow, HDC,
    HMONITOR, MONITORINFO, MONITOR_DEFAULTTONEAREST,
};
use windows::Win32::System::Com::{
    CoInitializeEx, CoUninitialize, COINIT_APARTMENTTHREADED, STGM_CREATE,
    STGM_SHARE_DENY_NONE, STGM_WRITE,
};
use windows::Win32::UI::Shell::SHCreateStreamOnFileEx;
use windows::Win32::System::LibraryLoader::GetModuleHandleW;
use windows::Win32::UI::HiDpi::{
    SetProcessDpiAwarenessContext, DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{
    RegisterHotKey, ReleaseCapture, UnregisterHotKey, HOT_KEY_MODIFIERS, VK_F11,
};
use windows::Win32::UI::WindowsAndMessaging::{
    BringWindowToTop, CreateWindowExW, DefWindowProcW, DispatchMessageW, GetClientRect,
    GetWindowPlacement, GetWindowRect, IsIconic, IsZoomed, LoadCursorW, LoadIconW,
    PostMessageW, PostQuitMessage, RegisterClassW, SendMessageW, SetForegroundWindow, SetTimer,
    SetWindowDisplayAffinity, SetWindowPos, ShowWindow, TranslateMessage, CS_HREDRAW, CS_VREDRAW,
    DestroyWindow, HTCAPTION, HWND_NOTOPMOST, HWND_TOPMOST, ICON_BIG, ICON_SMALL, IDC_ARROW,
    MINMAXINFO, MSG, NCCALCSIZE_PARAMS, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOZORDER, SW_HIDE,
    SW_MAXIMIZE, SW_MINIMIZE, SW_RESTORE, SW_SHOW, SW_SHOWMAXIMIZED, SW_SHOWNOACTIVATE,
    WDA_EXCLUDEFROMCAPTURE, WDA_NONE, WINDOWPLACEMENT, WM_CREATE, WM_DESTROY, WM_GETMINMAXINFO,
    WM_HOTKEY, WM_MOVE, WM_NCCALCSIZE, WM_NCLBUTTONDOWN, WM_SETICON, WM_SIZE, WM_TIMER, WNDCLASSW,
    WS_CLIPCHILDREN, WS_OVERLAPPEDWINDOW, WS_POPUP,
};

const UI_HTML: &str = include_str!("ui.html");
const APPLE_THEME_JS: &str = include_str!("apple_theme.js");
const TAB_HELPER_JS: &str = include_str!("tab_helper.js");

const TIMER_SYSMON: usize = 1;
const HOTKEY_GAME: i32 = 9001;
const WM_DEEPL_DONE: u32 = 0x802A;
static DEEPL_QUEUE: OnceLock<Mutex<Vec<String>>> = OnceLock::new();

fn push_deepl_js(hwnd_raw: usize, js: String) {
    let q = DEEPL_QUEUE.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut guard) = q.lock() {
        guard.push(js);
    }
    if hwnd_raw != 0 {
        unsafe {
            let _ = PostMessageW(Some(HWND(hwnd_raw as *mut _)), WM_DEEPL_DONE, WPARAM(0), LPARAM(0));
        }
    }
}

#[derive(Deserialize, Debug)]
struct UiCmd {
    cmd: String,
    #[serde(default)]
    id: String,
    #[serde(default)]
    action: String,
    #[serde(default)]
    url: String,
    #[serde(default)]
    value: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    color: String,
    #[serde(default)]
    open: bool,
    #[serde(default)]
    background: bool,
    #[serde(default)]
    enabled: bool,
    #[serde(default)]
    sites: Vec<CustomSite>,
    #[serde(default)]
    sport_watchlist: Vec<SportWatchItem>,
    #[serde(default)]
    req_id: String,
    #[serde(default)]
    text: String,
    #[serde(default)]
    target_lang: String,
    #[serde(default)]
    source_lang: String,
    #[serde(default)]
    api_key: String,
    #[serde(default)]
    port: u16,
    #[serde(default)]
    username: String,
    #[serde(default)]
    password: String,
}

struct TabState {
    #[allow(dead_code)]
    id: String,
    url: String,
    is_initialized: bool,
    is_initializing: bool,
    is_navigating: bool,
    controller: Option<ICoreWebView2Controller>,
    webview: Option<ICoreWebView2>,
}

struct AppState {
    hwnd: HWND,
    base_dir: PathBuf,
    settings: AppSettings,
    env: Option<ICoreWebView2Environment>,
    ui_top_ctrl: Option<ICoreWebView2Controller>,
    ui_top_wv: Option<ICoreWebView2>,
    ui_side_ctrl: Option<ICoreWebView2Controller>,
    ui_side_wv: Option<ICoreWebView2>,
    ai_hwnd: HWND,
    ui_ai_ctrl: Option<ICoreWebView2Controller>,
    ui_ai_wv: Option<ICoreWebView2>,
    ai_open: bool,
    ai_docked: bool,
    tabs: HashMap<String, TabState>,
    #[allow(dead_code)]
    tab_order: Vec<String>,
    bg_tabs: Vec<CustomSite>,
    active_tab: String,
    split_enabled: bool,
    split_secondary: String,
    pip_tab: Option<String>,
    game_mode: bool,
    audio_only: bool,
    tools_open: bool,
    modal_open: bool,
    saved_bounds: RECT,
    saved_maximized: bool,
    #[allow(dead_code)]
    extensions_loaded: bool,
    cpu_mon: CpuMonitor,
    mpv: MpvRunner,
    turbo_js: String,
    streamer_sensitive_active: bool,
    streamer_shield_active: bool,
    streamer_force_hide: bool,
    zoom_factor: f64,
    tab_muted: bool,
}

thread_local! {
    static STATE: RefCell<Option<Rc<RefCell<AppState>>>> = RefCell::new(None);
}

fn with_state<F: FnOnce(&Rc<RefCell<AppState>>)>(f: F) {
    STATE.with(|s| {
        if let Some(rc) = s.borrow().as_ref() {
            f(rc);
        }
    });
}

fn is_blocked_scheme(raw: &str) -> bool {
    let lower = raw.trim().to_ascii_lowercase();
    let blocked = [
        "javascript:",
        "file:",
        "data:",
        "vbscript:",
        "edge:",
        "about:",
        "blob:",
    ];
    if blocked.iter().any(|s| lower.starts_with(s)) {
        return true;
    }
    if lower.contains("://") && !lower.starts_with("http://") && !lower.starts_with("https://") {
        return true;
    }
    false
}

fn sanitize_http_url(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .collect();
    if cleaned.is_empty() || is_blocked_scheme(&cleaned) {
        return None;
    }
    let lower = cleaned.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        Some(cleaned)
    } else if cleaned.contains('.') && !cleaned.contains(' ') {
        Some(format!("https://{cleaned}"))
    } else {
        None
    }
}

fn sanitize_quality(raw: &str) -> &'static str {
    match raw.trim() {
        "max" => "max",
        "hd2160" => "hd2160",
        "hd1440" => "hd1440",
        "hd1080" => "hd1080",
        "hd720" => "hd720",
        "auto" => "auto",
        "2160p" => "2160p",
        "1440p" => "1440p",
        "1080p" => "1080p",
        "720p" => "720p",
        "480p" => "480p",
        "360p" => "360p",
        _ => "max",
    }
}

fn sanitize_color(raw: &str) -> String {
    let t = raw.trim();
    if let Some(hex) = t.strip_prefix('#') {
        if (hex.len() == 3 || hex.len() == 6) && hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return format!("#{hex}");
        }
    }
    "#0a84ff".to_string()
}

fn sanitize_font(raw: &str) -> &'static str {
    match raw.trim() {
        "system" => "system",
        "segoe" => "segoe",
        "mono" => "mono",
        "serif" => "serif",
        "rounded" => "rounded",
        _ => "system",
    }
}

fn sanitize_rate(raw: &str) -> &'static str {
    match raw.trim() {
        "1.0" => "1.0",
        "1.25" => "1.25",
        "1.5" => "1.5",
        "1.75" => "1.75",
        "2.0" => "2.0",
        _ => "1.0",
    }
}

fn sanitize_ui_style(raw: &str) -> &'static str {
    match raw.trim() {
        "macos" => "macos",
        "android" => "android",
        "fluent" => "fluent",
        "oled" => "oled",
        _ => "macos",
    }
}

fn sanitize_ui_radius(raw: &str) -> &'static str {
    match raw.trim() {
        "sharp" => "sharp",
        "standard" => "standard",
        "pill" => "pill",
        _ => "standard",
    }
}

fn sanitize_ui_density(raw: &str) -> &'static str {
    match raw.trim() {
        "compact" => "compact",
        "normal" => "normal",
        "touch" => "touch",
        _ => "normal",
    }
}

fn build_prefs_json(s: &AppSettings) -> String {
    serde_json::json!({
        "quality": sanitize_quality(&s.quality_lock),
        "turbo": s.turbo_shield,
        "apple": s.apple_theme,
        "clarity": s.clarity_mode,
        "font": sanitize_font(&s.font_family),
        "accent": sanitize_color(&s.accent_color),
        "ytCinema": s.yt_cinema_plus,
        "ytShorts": s.yt_hide_shorts,
        "ytComments": s.yt_hide_comments,
        "ytRate": sanitize_rate(&s.yt_playback_rate),
        "forceDark": s.force_dark,
        "nightLight": s.night_light,
        "lightTheme": s.light_theme,
        "heliumHardening": s.helium_hardening,
        "streamerMode": s.streamer_mode,
        "streamerAutoShield": s.streamer_auto_shield,
        "streamerBlurDom": s.streamer_blur_dom,
        "sportWatchlist": s.sport_watchlist
    })
    .to_string()
}

fn is_sensitive_url(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    if lower.is_empty() {
        return false;
    }
    const SENSITIVE_PATTERNS: &[&str] = &[
        "accounts.google.",
        "mail.google.",
        "myaccount.google.",
        "drive.google.",
        "contacts.google.",
        "messages.google.",
        "outlook.live.",
        "outlook.office",
        "mail.yahoo.",
        "proton.me",
        "mail.proton",
        "web.whatsapp.com",
        "web.telegram.org",
        "discord.com/channels/@me",
        "turkiye.gov.tr",
        "giris.turkiye.gov.tr",
        "garantibbva",
        "isbank.com.tr",
        "akbank.com",
        "yapikredi.com.tr",
        "ziraatbank.com.tr",
        "enpara.com",
        "papara.com",
        "paypal.com",
        "stripe.com/dashboard",
        "/login",
        "/signin",
        "/sign-in",
        "/auth",
        "/oauth",
        "/sso",
        "/password",
        "/sifre",
        "/2fa",
        "/mfa",
        "/checkout",
        "login.",
        "signin.",
        "auth.",
    ];
    SENSITIVE_PATTERNS.iter().any(|p| lower.contains(p))
}

unsafe extern "system" fn enum_monitors_proc(
    hmon: HMONITOR,
    _hdc: HDC,
    _lprc: *mut RECT,
    lparam: LPARAM,
) -> BOOL {
    let vec_ptr = lparam.0 as *mut Vec<HMONITOR>;
    if !vec_ptr.is_null() {
        (*vec_ptr).push(hmon);
    }
    BOOL(1)
}

fn get_all_monitors() -> Vec<HMONITOR> {
    let mut monitors: Vec<HMONITOR> = Vec::new();
    unsafe {
        let _ = EnumDisplayMonitors(
            None,
            None,
            Some(enum_monitors_proc),
            LPARAM(&mut monitors as *mut Vec<HMONITOR> as isize),
        );
    }
    monitors
}

fn apply_streamer_shield(state_rc: &Rc<RefCell<AppState>>) {
    let (hwnd, ai_hwnd, want_shield, changed) = {
        let mut st = state_rc.borrow_mut();
        let active_url = st
            .tabs
            .get(&st.active_tab)
            .map(|t| t.url.clone())
            .unwrap_or_default();
        let sensitive = is_sensitive_url(&active_url) || st.streamer_sensitive_active;
        let want = st.settings.streamer_mode
            && (st.streamer_force_hide || (st.settings.streamer_auto_shield && sensitive));
        let changed = want != st.streamer_shield_active;
        st.streamer_shield_active = want;
        (st.hwnd, st.ai_hwnd, want, changed)
    };
    if changed && hwnd.0 as usize != 0 {
        unsafe {
            let affinity = if want_shield {
                WDA_EXCLUDEFROMCAPTURE
            } else {
                WDA_NONE
            };
            let _ = SetWindowDisplayAffinity(hwnd, affinity);
            if ai_hwnd.0 as usize != 0 {
                let _ = SetWindowDisplayAffinity(ai_hwnd, affinity);
            }
        }
    }
}

fn move_to_secondary_monitor(state_rc: &Rc<RefCell<AppState>>) -> bool {
    let hwnd = state_rc.borrow().hwnd;
    if hwnd.0 as usize == 0 {
        return false;
    }
    let monitors = get_all_monitors();
    if monitors.len() < 2 {
        return false;
    }
    unsafe {
        let current = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
        let idx = monitors.iter().position(|&m| m == current).unwrap_or(0);
        let next_mon = monitors[(idx + 1) % monitors.len()];
        let mut mi = MONITORINFO {
            cbSize: std::mem::size_of::<MONITORINFO>() as u32,
            ..Default::default()
        };
        if GetMonitorInfoW(next_mon, &mut mi).as_bool() {
            let wr = mi.rcWork;
            let was_max = IsZoomed(hwnd).as_bool();
            if was_max {
                let _ = ShowWindow(hwnd, SW_RESTORE);
            }
            let w = (wr.right - wr.left).max(960);
            let h = (wr.bottom - wr.top).max(640);
            let _ = SetWindowPos(
                hwnd,
                None,
                wr.left + 40,
                wr.top + 40,
                (w - 80).max(900),
                (h - 80).max(600),
                SWP_NOZORDER | SWP_FRAMECHANGED,
            );
            if was_max {
                let _ = ShowWindow(hwnd, SW_MAXIMIZE);
            }
            return true;
        }
    }
    false
}

fn load_local_addons_script(base: &Path) -> String {
    let dir = base.join("local_addons");
    if !dir.exists() {
        return String::new();
    }
    let Ok(entries) = fs::read_dir(&dir) else {
        return String::new();
    };
    let mut paths: Vec<PathBuf> = entries.filter_map(|e| e.ok().map(|x| x.path())).collect();
    paths.sort();

    let mut out = String::new();
    for p in paths {
        if !p.is_file() {
            continue;
        }
        let ext = p
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_ascii_lowercase();
        let Ok(content) = fs::read_to_string(&p) else {
            continue;
        };
        if ext == "css" {
            let escaped = serde_json::to_string(&content).unwrap_or_else(|_| "\"\"".to_string());
            out.push_str(&format!(
                "\n(function(){{try{{var s=document.createElement('style');s.setAttribute('data-velox-local','1');s.textContent={escaped};(document.head||document.documentElement).appendChild(s);}}catch(e){{}}}})();\n"
            ));
        } else if ext == "js" {
            out.push_str(&format!("\n;(function(){{try{{\n{content}\n}}catch(e){{}}}})();\n"));
        }
    }
    out
}

fn url_encode_query(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() * 2);
    for b in raw.trim().bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            c if !c.is_ascii_control() => {
                out.push_str(&format!("%{:02X}", c));
            }
            _ => {}
        }
    }
    out
}

fn main() {
    unsafe {
        let _ = SetProcessDpiAwarenessContext(DPI_AWARENESS_CONTEXT_PER_MONITOR_AWARE_V2);
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }

    let base = app_dir();
    let settings = load_settings(&base);
    let turbo_js = fs::read_to_string(base.join("scripts").join("turbo_inject.js")).unwrap_or_default();

    let mut tabs = HashMap::new();
    tabs.insert(
        "kick".to_string(),
        TabState {
            id: "kick".to_string(),
            url: "https://kick.com".to_string(),
            is_initialized: false,
            is_initializing: false,
            is_navigating: false,
            controller: None,
            webview: None,
        },
    );
    tabs.insert(
        "yt".to_string(),
        TabState {
            id: "yt".to_string(),
            url: "https://www.youtube.com".to_string(),
            is_initialized: false,
            is_initializing: false,
            is_navigating: false,
            controller: None,
            webview: None,
        },
    );

    let mut tab_order = vec!["kick".to_string(), "yt".to_string()];
    for cs in &settings.custom_sites {
        tabs.insert(
            cs.id.clone(),
            TabState {
                id: cs.id.clone(),
                url: cs.url.clone(),
                is_initialized: false,
                is_initializing: false,
                is_navigating: false,
                controller: None,
                webview: None,
            },
        );
        tab_order.push(cs.id.clone());
    }

    let state = Rc::new(RefCell::new(AppState {
        hwnd: HWND::default(),
        base_dir: base,
        settings: settings.clone(),
        env: None,
        ui_top_ctrl: None,
        ui_top_wv: None,
        ui_side_ctrl: None,
        ui_side_wv: None,
        ai_hwnd: HWND::default(),
        ui_ai_ctrl: None,
        ui_ai_wv: None,
        ai_open: false,
        ai_docked: false,
        tabs,
        tab_order,
        bg_tabs: Vec::new(),
        active_tab: String::new(),
        split_enabled: false,
        split_secondary: "yt".to_string(),
        pip_tab: None,
        game_mode: false,
        audio_only: false,
        tools_open: false,
        modal_open: false,
        saved_bounds: RECT::default(),
        saved_maximized: false,
        extensions_loaded: false,
        cpu_mon: CpuMonitor::default(),
        mpv: MpvRunner::new(),
        turbo_js,
        streamer_sensitive_active: false,
        streamer_shield_active: false,
        streamer_force_hide: false,
        zoom_factor: settings.zoom_factor.clamp(0.5, 2.5),
        tab_muted: false,
    }));

    STATE.with(|s| *s.borrow_mut() = Some(state.clone()));

    unsafe {
        let hinstance = GetModuleHandleW(None).unwrap();
        let class_name = w!("VeloxBrowserWindow");
        let bg_brush = CreateSolidBrush(windows::Win32::Foundation::COLORREF(0x00130D0B));

        let app_icon = LoadIconW(Some(hinstance.into()), PCWSTR(1 as *const u16)).unwrap_or_default();

        let wc = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(wnd_proc),
            hInstance: hinstance.into(),
            hIcon: app_icon,
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap(),
            hbrBackground: bg_brush,
            lpszClassName: class_name,
            ..Default::default()
        };
        RegisterClassW(&wc);

        let x = if settings.window_x >= 0 { settings.window_x } else { 100 };
        let y = if settings.window_y >= 0 { settings.window_y } else { 60 };
        let w_px = settings.window_w.max(1024);
        let h_px = settings.window_h.max(640);

        let hwnd = CreateWindowExW(
            Default::default(),
            class_name,
            w!("Velox"),
            WS_OVERLAPPEDWINDOW | WS_CLIPCHILDREN,
            x,
            y,
            w_px,
            h_px,
            None,
            None,
            Some(hinstance.into()),
            None,
        )
        .unwrap();

        state.borrow_mut().hwnd = hwnd;
        if !app_icon.is_invalid() {
            SendMessageW(hwnd, WM_SETICON, Some(WPARAM(ICON_BIG as usize)), Some(LPARAM(app_icon.0 as isize)));
            SendMessageW(hwnd, WM_SETICON, Some(WPARAM(ICON_SMALL as usize)), Some(LPARAM(app_icon.0 as isize)));
        }

        let dark: i32 = 1;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &dark as *const _ as *const _,
            4,
        );
        let corner = DWMWCP_ROUND;
        let _ = DwmSetWindowAttribute(
            hwnd,
            DWMWA_WINDOW_CORNER_PREFERENCE,
            &corner as *const _ as *const _,
            4,
        );

        let ai_class = w!("VeloxAiExtPopup");
        let ai_wc = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(ai_popup_wnd_proc),
            hInstance: hinstance.into(),
            hCursor: LoadCursorW(None, IDC_ARROW).unwrap(),
            hbrBackground: bg_brush,
            lpszClassName: ai_class,
            ..Default::default()
        };
        RegisterClassW(&ai_wc);
        if let Ok(ai_hwnd) = CreateWindowExW(
            Default::default(),
            ai_class,
            w!("Velox AI"),
            WS_POPUP | WS_CLIPCHILDREN,
            0,
            0,
            416,
            572,
            Some(hwnd),
            None,
            Some(hinstance.into()),
            None,
        ) {
            let _ = DwmSetWindowAttribute(
                ai_hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                &dark as *const _ as *const _,
                4,
            );
            let _ = DwmSetWindowAttribute(
                ai_hwnd,
                DWMWA_WINDOW_CORNER_PREFERENCE,
                &corner as *const _ as *const _,
                4,
            );
            state.borrow_mut().ai_hwnd = ai_hwnd;
        }

        let _ = ShowWindow(hwnd, SW_SHOWMAXIMIZED);
        let _ = BringWindowToTop(hwnd);
        let _ = SetForegroundWindow(hwnd);
        let _ = RegisterHotKey(Some(hwnd), HOTKEY_GAME, HOT_KEY_MODIFIERS(0), VK_F11.0 as u32);
        SetTimer(Some(hwnd), TIMER_SYSMON, 2000, None);

        init_webview_env(state.clone());

        let mut msg = MSG::default();
        while windows::Win32::UI::WindowsAndMessaging::GetMessageW(&mut msg, None, 0, 0).into() {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }

        let _ = UnregisterHotKey(Some(hwnd), HOTKEY_GAME);
        CoUninitialize();
    }
}

unsafe extern "system" fn wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    match msg {
        WM_CREATE => LRESULT(0),
        WM_GETMINMAXINFO => {
            let mmi = &mut *(lparam.0 as *mut MINMAXINFO);
            let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if GetMonitorInfoW(hmon, &mut mi).as_bool() {
                let work = mi.rcWork;
                let mon = mi.rcMonitor;
                mmi.ptMaxPosition.x = work.left - mon.left;
                mmi.ptMaxPosition.y = work.top - mon.top;
                mmi.ptMaxSize.x = work.right - work.left;
                mmi.ptMaxSize.y = work.bottom - work.top;
            }
            LRESULT(0)
        }
        WM_NCCALCSIZE => {
            if wparam.0 != 0 {
                let ncp = &mut *(lparam.0 as *mut NCCALCSIZE_PARAMS);
                if IsZoomed(hwnd).as_bool() {
                    let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
                    let mut mi = MONITORINFO {
                        cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                        ..Default::default()
                    };
                    if GetMonitorInfoW(hmon, &mut mi).as_bool() {
                        ncp.rgrc[0] = mi.rcWork;
                    }
                }
                return LRESULT(0);
            }
            DefWindowProcW(hwnd, msg, wparam, lparam)
        }
        WM_SIZE | WM_MOVE => {
            with_state(|rc| {
                layout_webviews(rc);
            });
            LRESULT(0)
        }
        WM_TIMER => {
            if wparam.0 == TIMER_SYSMON {
                with_state(|rc| {
                    push_stats_only(rc);
                });
            }
            LRESULT(0)
        }
        WM_HOTKEY => {
            if wparam.0 as i32 == HOTKEY_GAME {
                with_state(|rc| {
                    toggle_game_mode(rc);
                });
            }
            LRESULT(0)
        }
        WM_DEEPL_DONE => {
            if let Some(q) = DEEPL_QUEUE.get() {
                let items: Vec<String> = if let Ok(mut guard) = q.lock() {
                    guard.drain(..).collect()
                } else {
                    Vec::new()
                };
                if !items.is_empty() {
                    with_state(|rc| {
                        for js in &items {
                            exec_ui_js(rc, js);
                        }
                    });
                }
            }
            LRESULT(0)
        }
        WM_DESTROY => {
            with_state(|rc| {
                let mut st = rc.borrow_mut();
                st.mpv.stop();
                st.settings.last_kick_url = "https://kick.com".to_string();
                st.settings.last_you_tube_url = "https://www.youtube.com".to_string();
                let mut wp = WINDOWPLACEMENT::default();
                wp.length = std::mem::size_of::<WINDOWPLACEMENT>() as u32;
                if GetWindowPlacement(hwnd, &mut wp).is_ok() {
                    st.settings.window_maximized = IsZoomed(hwnd).as_bool();
                    let r = wp.rcNormalPosition;
                    if r.right > r.left && r.bottom > r.top {
                        st.settings.window_x = r.left;
                        st.settings.window_y = r.top;
                        st.settings.window_w = r.right - r.left;
                        st.settings.window_h = r.bottom - r.top;
                    }
                }
                save_settings(&st.base_dir, &st.settings);

                if let Some(c) = st.ui_top_ctrl.take() {
                    let _ = c.Close();
                }
                if let Some(c) = st.ui_side_ctrl.take() {
                    let _ = c.Close();
                }
                if let Some(c) = st.ui_ai_ctrl.take() {
                    let _ = c.Close();
                }
                st.ui_ai_wv = None;
                if st.ai_hwnd.0 as usize != 0 {
                    let _ = DestroyWindow(st.ai_hwnd);
                    st.ai_hwnd = HWND::default();
                }
                for t in st.tabs.values_mut() {
                    if let Some(c) = t.controller.take() {
                        let _ = c.Close();
                    }
                    t.webview = None;
                }
            });
            PostQuitMessage(0);
            LRESULT(0)
        }
        _ => DefWindowProcW(hwnd, msg, wparam, lparam),
    }
}

fn init_webview_env(state_rc: Rc<RefCell<AppState>>) {
    init_webview_env_with_profile(state_rc, "ProfilVerisi", false);
}

fn init_webview_env_with_profile(state_rc: Rc<RefCell<AppState>>, profile_name: &str, is_fallback: bool) {
    let base_dir = state_rc.borrow().base_dir.clone();
    let user_data = base_dir.join(profile_name);
    let _ = fs::create_dir_all(&user_data);

    let opts = webview2_com::CoreWebView2EnvironmentOptions::default();
    unsafe {
        opts.set_additional_browser_arguments(
            "--disable-background-timer-throttling --disable-renderer-backgrounding --ignore-gpu-blocklist --enable-gpu-rasterization".to_string(),
        );
    }
    let opts_iface: ICoreWebView2EnvironmentOptions = opts.into();

    let user_data_h = HSTRING::from(user_data.to_string_lossy().as_ref());
    let state_clone = state_rc.clone();

    let handler = CreateCoreWebView2EnvironmentCompletedHandler::create(Box::new(
        move |res, env_opt| {
            if res.is_ok() {
                if let Some(env) = env_opt {
                    state_clone.borrow_mut().env = Some(env);
                    create_ui_webviews(state_clone.clone(), is_fallback);
                }
            }
            Ok(())
        },
    ));

    unsafe {
        let _ = CreateCoreWebView2EnvironmentWithOptions(
            PCWSTR::null(),
            &user_data_h,
            &opts_iface,
            &handler,
        );
    }
}

fn create_ui_webviews(state_rc: Rc<RefCell<AppState>>, is_fallback: bool) {
    let (hwnd, env) = {
        let st = state_rc.borrow();
        (st.hwnd, st.env.clone())
    };
    let Some(env) = env else { return };

    let st1 = state_rc.clone();
    let h1 = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |res, ctrl_opt| {
        if let Err(e) = &res {
            if !is_fallback && e.code().0 as u32 == 0x800700AA {
                init_webview_env_with_profile(st1.clone(), "ProfilVerisi_Yedek", true);
                return Ok(());
            }
        }
        if res.is_ok() {
            if let Some(ctrl) = ctrl_opt {
                unsafe {
                    if let Ok(wv) = ctrl.CoreWebView2() {
                        setup_ui_webview(&wv, st1.clone(), "topbar");
                        {
                            let mut st = st1.borrow_mut();
                            st.ui_top_ctrl = Some(ctrl);
                            st.ui_top_wv = Some(wv);
                        }
                        layout_webviews(&st1);
                        push_ui_state(&st1);
                    }
                }
            }
        }
        Ok(())
    }));
    unsafe {
        let _ = env.CreateCoreWebView2Controller(hwnd, &h1);
    }

    if state_rc.borrow().settings.layout_mode == "dock" {
        ensure_side_ui_webview(state_rc);
    }
}

fn ensure_side_ui_webview(state_rc: Rc<RefCell<AppState>>) {
    let (hwnd, env, already) = {
        let st = state_rc.borrow();
        (st.hwnd, st.env.clone(), st.ui_side_ctrl.is_some())
    };
    if already {
        return;
    }
    let Some(env) = env else { return };

    let st2 = state_rc.clone();
    let h2 = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |res, ctrl_opt| {
        if res.is_ok() {
            if let Some(ctrl) = ctrl_opt {
                unsafe {
                    if let Ok(wv) = ctrl.CoreWebView2() {
                        setup_ui_webview(&wv, st2.clone(), "dockside");
                        {
                            let mut st = st2.borrow_mut();
                            st.ui_side_ctrl = Some(ctrl);
                            st.ui_side_wv = Some(wv);
                        }
                        layout_webviews(&st2);
                        push_ui_state(&st2);
                    }
                }
            }
        }
        Ok(())
    }));
    unsafe {
        let _ = env.CreateCoreWebView2Controller(hwnd, &h2);
    }
}

unsafe extern "system" fn ai_popup_wnd_proc(
    hwnd: HWND,
    msg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
) -> LRESULT {
    DefWindowProcW(hwnd, msg, wparam, lparam)
}

fn ensure_ai_popup_webview(state_rc: Rc<RefCell<AppState>>) {
    let (ai_hwnd, env, already) = {
        let st = state_rc.borrow();
        (st.ai_hwnd, st.env.clone(), st.ui_ai_ctrl.is_some())
    };
    if already || ai_hwnd.0 as usize == 0 {
        return;
    }
    let Some(env) = env else { return };

    let st_ai = state_rc.clone();
    let h_ai = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |res, ctrl_opt| {
        if res.is_ok() {
            if let Some(ctrl) = ctrl_opt {
                unsafe {
                    if let Ok(wv) = ctrl.CoreWebView2() {
                        setup_ui_webview(&wv, st_ai.clone(), "aipopup");
                        {
                            let mut st = st_ai.borrow_mut();
                            st.ui_ai_ctrl = Some(ctrl);
                            st.ui_ai_wv = Some(wv);
                        }
                        layout_webviews(&st_ai);
                        push_ui_state(&st_ai);
                        refresh_ai_page_context(&st_ai);
                    }
                }
            }
        }
        Ok(())
    }));
    unsafe {
        let _ = env.CreateCoreWebView2Controller(ai_hwnd, &h_ai);
    }
}

fn refresh_ai_page_context(state_rc: &Rc<RefCell<AppState>>) {
    let (tab_wv, ui_top, ui_ai) = {
        let st = state_rc.borrow();
        let active = st.active_tab.clone();
        let t_wv = st.tabs.get(&active).and_then(|t| t.webview.clone());
        (t_wv, st.ui_top_wv.clone(), st.ui_ai_wv.clone())
    };
    let Some(tab_wv) = tab_wv else {
        let js = HSTRING::from("window.onPageContextExtracted && window.onPageContextExtracted(null);");
        if let Some(wv) = ui_ai {
            unsafe { let _ = wv.ExecuteScript(&js, None); }
        }
        if let Some(wv) = ui_top {
            unsafe { let _ = wv.ExecuteScript(&js, None); }
        }
        return;
    };

    let script = HSTRING::from(r#"(() => {
        const sel = (window.getSelection ? window.getSelection().toString() : '').trim();
        const mainEl = document.querySelector('article, main, [role="main"]') || document.body;
        const raw = (mainEl && mainEl.innerText ? mainEl.innerText : '').replace(/\s+\n/g, '\n').trim();
        return {
            title: document.title || '',
            url: location.href || '',
            selection: sel.slice(0, 8000),
            text: raw.slice(0, 14000)
        };
    })()"#);
    let ctx_handler = ExecuteScriptCompletedHandler::create(Box::new(move |res, result_str| {
        let payload = if res.is_ok() && !result_str.is_empty() && result_str != "null" {
            result_str
        } else {
            "null".to_string()
        };
        let js = HSTRING::from(format!(
            "window.onPageContextExtracted && window.onPageContextExtracted({payload});"
        ));
        if let Some(wv) = &ui_ai {
            unsafe { let _ = wv.ExecuteScript(&js, None); }
        }
        if let Some(wv) = &ui_top {
            unsafe { let _ = wv.ExecuteScript(&js, None); }
        }
        Ok(())
    }));
    unsafe {
        let _ = tab_wv.ExecuteScript(&script, &ctx_handler);
    }
}

unsafe fn setup_ui_webview(wv: &ICoreWebView2, state_rc: Rc<RefCell<AppState>>, fixed_mode: &str) {
    if let Ok(settings) = wv.Settings() {
        let _ = settings.SetAreDefaultContextMenusEnabled(false);
        let _ = settings.SetAreDevToolsEnabled(false);
        let _ = settings.SetIsStatusBarEnabled(false);
        let _ = settings.SetAreHostObjectsAllowed(false);
    }

    let st_msg = state_rc.clone();
    let msg_handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args_opt| {
        if let Some(args) = args_opt {
            let mut pw = PWSTR::null();
            if args.TryGetWebMessageAsString(&mut pw).is_ok() && !pw.is_null() {
                let s = pw.to_string().unwrap_or_default();
                unsafe {
                    windows::Win32::System::Com::CoTaskMemFree(Some(pw.0 as *const _));
                }
                if let Ok(cmd) = serde_json::from_str::<UiCmd>(&s) {
                    handle_ui_cmd(&st_msg, cmd);
                }
            }
        }
        Ok(())
    }));
    let mut tok = 0i64;
    let _ = wv.add_WebMessageReceived(&msg_handler, &mut tok);

    let mode_script = if fixed_mode == "dockside" {
        "window.__INITIAL_UI_MODE__ = 'dockside'; window.setUiMode && window.setUiMode('dockside');".to_string()
    } else if fixed_mode == "aipopup" {
        "window.__INITIAL_UI_MODE__ = 'aipopup'; window.setUiMode && window.setUiMode('aipopup');".to_string()
    } else {
        let layout = state_rc.borrow().settings.layout_mode.clone();
        let m = if layout == "dock" { "dockbar" } else { "topbar" };
        format!("window.__INITIAL_UI_MODE__ = '{m}'; window.setUiMode && window.setUiMode('{m}');")
    };
    let mode_h = HSTRING::from(mode_script);
    let _ = wv.AddScriptToExecuteOnDocumentCreated(&mode_h, None);

    let html_h = HSTRING::from(UI_HTML);
    let _ = wv.NavigateToString(&html_h);
}

fn ensure_tab_initialized(state_rc: Rc<RefCell<AppState>>, tab_id: &str) {
    let (hwnd, env, initial_url, needs_init) = {
        let mut st = state_rc.borrow_mut();
        let initial_url = {
            let Some(t) = st.tabs.get_mut(tab_id) else { return };
            if t.is_initialized || t.is_initializing {
                return;
            }
            t.is_initializing = true;
            t.url.clone()
        };
        (st.hwnd, st.env.clone(), initial_url, true)
    };
    if !needs_init {
        return;
    }
    let Some(env) = env else { return };

    let st_c = state_rc.clone();
    let tid = tab_id.to_string();

    let handler = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |res, ctrl_opt| {
        if res.is_err() {
            if let Some(t) = st_c.borrow_mut().tabs.get_mut(&tid) {
                t.is_initializing = false;
            }
            return Ok(());
        }
        if let Some(ctrl) = ctrl_opt {
            unsafe {
                if let Ok(wv) = ctrl.CoreWebView2() {
                    let light_theme = st_c.borrow().settings.light_theme;
                    apply_color_scheme_to_webview(&wv, light_theme);
                    configure_tab_webview(&wv, st_c.clone(), &tid);
                    let saved_zoom = st_c.borrow().zoom_factor.clamp(0.5, 2.5);
                    let _ = ctrl.SetZoomFactor(saved_zoom);

                    let st_ns = st_c.clone();
                    let tid_ns = tid.clone();
                    let ns_handler = NavigationStartingEventHandler::create(Box::new(move |_, _| {
                        if let Some(t) = st_ns.borrow_mut().tabs.get_mut(&tid_ns) {
                            t.is_navigating = true;
                        }
                        Ok(())
                    }));
                    let mut tok_ns = 0i64;
                    let _ = wv.add_NavigationStarting(&ns_handler, &mut tok_ns);

                    let st_nc = st_c.clone();
                    let tid_nc = tid.clone();
                    let nc_handler = NavigationCompletedEventHandler::create(Box::new(move |_, _| {
                        let (zf, ctrl_opt) = {
                            let mut st = st_nc.borrow_mut();
                            let z = st.zoom_factor.clamp(0.5, 2.5);
                            if let Some(t) = st.tabs.get_mut(&tid_nc) {
                                t.is_navigating = false;
                                (z, t.controller.clone())
                            } else {
                                (z, None)
                            }
                        };
                        if let Some(c) = ctrl_opt {
                            let _ = c.SetZoomFactor(zf);
                        }
                        Ok(())
                    }));
                    let mut tok_nc = 0i64;
                    let _ = wv.add_NavigationCompleted(&nc_handler, &mut tok_nc);

                    let st_zf = st_c.clone();
                    let tid_zf = tid.clone();
                    let zf_handler = ZoomFactorChangedEventHandler::create(Box::new(move |ctrl_opt, _| {
                        let Some(c) = ctrl_opt else { return Ok(()) };
                        let (is_nav, cur_saved) = {
                            let st = st_zf.borrow();
                            let nav = st.tabs.get(&tid_zf).map(|t| t.is_navigating).unwrap_or(false);
                            (nav, st.zoom_factor.clamp(0.5, 2.5))
                        };
                        if is_nav {
                            let _ = c.SetZoomFactor(cur_saved);
                            return Ok(());
                        }
                        let mut new_zf = cur_saved;
                        if c.ZoomFactor(&mut new_zf).is_ok() {
                            let clamped = new_zf.clamp(0.5, 2.5);
                            if (clamped - cur_saved).abs() > 0.01 {
                                let other_ctrls: Vec<ICoreWebView2Controller> = {
                                    let mut st = st_zf.borrow_mut();
                                    st.zoom_factor = clamped;
                                    st.settings.zoom_factor = clamped;
                                    save_settings(&st.base_dir, &st.settings);
                                    st.tabs
                                        .iter()
                                        .filter(|(k, _)| k.as_str() != tid_zf.as_str())
                                        .filter_map(|(_, t)| t.controller.clone())
                                        .collect()
                                };
                                for oc in other_ctrls {
                                    let _ = oc.SetZoomFactor(clamped);
                                }
                                push_ui_state(&st_zf);
                            }
                        }
                        Ok(())
                    }));
                    let mut tok_zf = 0i64;
                    let _ = ctrl.add_ZoomFactorChanged(&zf_handler, &mut tok_zf);

                    {
                        let mut st = st_c.borrow_mut();
                        if let Some(t) = st.tabs.get_mut(&tid) {
                            t.controller = Some(ctrl);
                            t.webview = Some(wv.clone());
                            t.is_initialized = true;
                            t.is_initializing = false;
                        }
                    }
                    layout_webviews(&st_c);
                    let url_h = HSTRING::from(initial_url.as_str());
                    let _ = wv.Navigate(&url_h);
                }
            }
        }
        Ok(())
    }));

    unsafe {
        let _ = env.CreateCoreWebView2Controller(hwnd, &handler);
    }
}

unsafe fn configure_tab_webview(
    wv: &ICoreWebView2,
    state_rc: Rc<RefCell<AppState>>,
    tab_id: &str,
) {
    if let Ok(settings) = wv.Settings() {
        let _ = settings.SetIsStatusBarEnabled(false);
        let _ = settings.SetAreDefaultScriptDialogsEnabled(true);
        let _ = settings.SetAreHostObjectsAllowed(false);
    }

    let (cfg_json, turbo_js, local_js) = {
        let st = state_rc.borrow();
        let c = build_prefs_json(&st.settings);
        let addons = if st.settings.local_addons_enabled {
            load_local_addons_script(&st.base_dir)
        } else {
            String::new()
        };
        (c, st.turbo_js.clone(), addons)
    };
    let combined = format!(
        "window.__KICKYT_CFG__ = {cfg_json};\n{turbo_js}\n{APPLE_THEME_JS}\n{TAB_HELPER_JS}\n{local_js}"
    );
    let script_h = HSTRING::from(combined);
    let _ = wv.AddScriptToExecuteOnDocumentCreated(&script_h, None);

    let st_src = state_rc.clone();
    let tid_src = tab_id.to_string();
    let src_handler = SourceChangedEventHandler::create(Box::new(move |wv_opt, _| {
        if let Some(w) = wv_opt {
            let mut pw = PWSTR::null();
            if w.Source(&mut pw).is_ok() && !pw.is_null() {
                let u = pw.to_string().unwrap_or_default();
                if let Some(t) = st_src.borrow_mut().tabs.get_mut(&tid_src) {
                    t.url = u;
                }
                apply_streamer_shield(&st_src);
                push_ui_state(&st_src);
            }
        }
        Ok(())
    }));
    let mut tok1 = 0i64;
    let _ = wv.add_SourceChanged(&src_handler, &mut tok1);

    let st_msg = state_rc.clone();
    let tid_msg = tab_id.to_string();
    let msg_handler = WebMessageReceivedEventHandler::create(Box::new(move |_, args_opt| {
        if let Some(args) = args_opt {
            let mut pw = PWSTR::null();
            if args.TryGetWebMessageAsString(&mut pw).is_ok() && !pw.is_null() {
                let msg_str = pw.to_string().unwrap_or_default();
                if msg_str == "velox:pip_enter" {
                    st_msg.borrow_mut().pip_tab = Some(tid_msg.clone());
                    layout_webviews(&st_msg);
                } else if msg_str == "velox:pip_leave" {
                    {
                        let mut st = st_msg.borrow_mut();
                        if st.pip_tab.as_deref() == Some(tid_msg.as_str()) {
                            st.pip_tab = None;
                        }
                    }
                    layout_webviews(&st_msg);
                } else if msg_str == "velox:focus_tab" {
                    let hwnd = {
                        let mut st = st_msg.borrow_mut();
                        st.active_tab = tid_msg.clone();
                        st.hwnd
                    };
                    unsafe {
                        if IsIconic(hwnd).as_bool() {
                            let _ = ShowWindow(hwnd, SW_RESTORE);
                        } else {
                            let _ = ShowWindow(hwnd, SW_SHOW);
                        }
                        let _ = BringWindowToTop(hwnd);
                        let _ = SetForegroundWindow(hwnd);
                    }
                    layout_webviews(&st_msg);
                    push_ui_state(&st_msg);
                } else if msg_str == "velox:sensitive_focus" {
                    st_msg.borrow_mut().streamer_sensitive_active = true;
                    apply_streamer_shield(&st_msg);
                    push_ui_state(&st_msg);
                } else if msg_str == "velox:sensitive_blur" {
                    st_msg.borrow_mut().streamer_sensitive_active = false;
                    apply_streamer_shield(&st_msg);
                    push_ui_state(&st_msg);
                } else if let Some(payload) = msg_str.strip_prefix("velox:open_bg_tab:") {
                    if let Ok(v) = serde_json::from_str::<serde_json::Value>(payload.trim()) {
                        let url = v.get("url").and_then(|x| x.as_str()).unwrap_or("");
                        let title = v.get("title").and_then(|x| x.as_str()).unwrap_or("");
                        let bg = v.get("bg").and_then(|x| x.as_bool()).unwrap_or(true);
                        spawn_temp_tab(&st_msg, url, title, bg);
                    }
                } else if let Some(payload) = msg_str.strip_prefix("velox:sport_goal:") {
                    let clean = payload.trim();
                    if serde_json::from_str::<serde_json::Value>(clean).is_ok() {
                        let js = HSTRING::from(format!("window.onVeloxSportGoal && window.onVeloxSportGoal({clean});"));
                        let st = st_msg.borrow();
                        if let Some(wv) = &st.ui_top_wv {
                            unsafe { let _ = wv.ExecuteScript(&js, None); }
                        }
                    }
                } else if let Some(payload) = msg_str.strip_prefix("velox:glance:") {
                    let clean = payload.trim();
                    if serde_json::from_str::<serde_json::Value>(clean).is_ok() {
                        let js = HSTRING::from(format!("window.onVeloxGlance && window.onVeloxGlance({clean});"));
                        let st = st_msg.borrow();
                        if let Some(wv) = &st.ui_top_wv {
                            unsafe { let _ = wv.ExecuteScript(&js, None); }
                        }
                    }
                } else if let Some(payload) = msg_str.strip_prefix("velox:inspect_result:") {
                    let clean = payload.trim();
                    if serde_json::from_str::<serde_json::Value>(clean).is_ok() {
                        let js = HSTRING::from(format!("window.onVeloxInspectResult && window.onVeloxInspectResult({clean});"));
                        let st = st_msg.borrow();
                        if let Some(wv) = &st.ui_top_wv {
                            unsafe { let _ = wv.ExecuteScript(&js, None); }
                        }
                    }
                } else if let Some(payload) = msg_str.strip_prefix("velox:deepl_grab:") {
                    let clean = payload.trim();
                    if serde_json::from_str::<serde_json::Value>(clean).is_ok() {
                        let js = HSTRING::from(format!("window.onVeloxDeepLGrab && window.onVeloxDeepLGrab({clean});"));
                        let st = st_msg.borrow();
                        if let Some(wv) = &st.ui_top_wv {
                            unsafe { let _ = wv.ExecuteScript(&js, None); }
                        }
                        if let Some(wv) = &st.ui_side_wv {
                            unsafe { let _ = wv.ExecuteScript(&js, None); }
                        }
                    }
                }
            }
        }
        Ok(())
    }));
    let mut tok2 = 0i64;
    let _ = wv.add_WebMessageReceived(&msg_handler, &mut tok2);

    let st_nw = state_rc.clone();
    let nw_handler = NewWindowRequestedEventHandler::create(Box::new(move |_, args_opt| {
        if let Some(args) = args_opt {
            let mut pw = PWSTR::null();
            if args.Uri(&mut pw).is_ok() && !pw.is_null() {
                let uri = pw.to_string().unwrap_or_default();
                let _ = args.SetHandled(true);
                spawn_temp_tab(&st_nw, &uri, "", true);
            }
        }
        Ok(())
    }));
    let mut tok3 = 0i64;
    let _ = wv.add_NewWindowRequested(&nw_handler, &mut tok3);
}

fn derive_temp_tab_name(raw_title: &str, clean_url: &str) -> String {
    let trimmed = raw_title.trim();
    if !trimmed.is_empty() {
        let mut s: String = trimmed.chars().take(22).collect();
        if trimmed.chars().count() > 22 {
            s.push_str("..");
        }
        return s;
    }
    let without_scheme = clean_url
        .split("://")
        .nth(1)
        .unwrap_or(clean_url)
        .trim_start_matches("www.");
    let host = without_scheme.split('/').next().unwrap_or("Sekme");
    let mut s: String = host.chars().take(20).collect();
    if s.is_empty() {
        s = "Yeni Sekme".to_string();
    }
    s
}

fn spawn_temp_tab(
    state_rc: &Rc<RefCell<AppState>>,
    raw_url: &str,
    raw_title: &str,
    background: bool,
) {
    let Some(clean_url) = sanitize_http_url(raw_url) else {
        return;
    };
    let ms = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let label = derive_temp_tab_name(raw_title, &clean_url);
    let color = if clean_url.contains("youtube.com") || clean_url.contains("youtu.be") {
        "#ff2d55".to_string()
    } else if clean_url.contains("kick.com") {
        "#53fc18".to_string()
    } else {
        "#0a84ff".to_string()
    };
    let new_id = {
        let mut st = state_rc.borrow_mut();
        let idx = st.bg_tabs.len() + 1;
        let id = format!("bg_{ms}_{idx}");
        st.bg_tabs.push(CustomSite {
            id: id.clone(),
            name: label,
            url: clean_url.clone(),
            color,
        });
        st.tabs.insert(
            id.clone(),
            TabState {
                id: id.clone(),
                url: clean_url,
                is_initialized: false,
                is_initializing: false,
                is_navigating: false,
                controller: None,
                webview: None,
            },
        );
        st.tab_order.push(id.clone());
        if !background || st.active_tab.is_empty() {
            st.active_tab = id.clone();
        }
        id
    };
    ensure_tab_initialized(state_rc.clone(), &new_id);
    layout_webviews(state_rc);
    push_ui_state(state_rc);
}

fn handle_ui_cmd(state_rc: &Rc<RefCell<AppState>>, cmd: UiCmd) {
    match cmd.cmd.as_str() {
        "switch_tab" => {
            {
                let mut st = state_rc.borrow_mut();
                st.streamer_sensitive_active = false;
                if st.tabs.contains_key(&cmd.id) {
                    st.active_tab = cmd.id.clone();
                    if st.split_secondary == st.active_tab {
                        st.split_secondary = if st.active_tab == "kick" {
                            "yt".to_string()
                        } else {
                            "kick".to_string()
                        };
                    }
                }
            }
            ensure_tab_initialized(state_rc.clone(), &cmd.id);
            apply_streamer_shield(state_rc);
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "nav" => {
            let wv_opt = {
                let st = state_rc.borrow();
                st.tabs.get(&st.active_tab).and_then(|t| t.webview.clone())
            };
            if let Some(wv) = wv_opt {
                unsafe {
                    match cmd.action.as_str() {
                        "back" => { let _ = wv.GoBack(); }
                        "forward" => { let _ = wv.GoForward(); }
                        "reload" => { let _ = wv.Reload(); }
                        _ => {}
                    }
                }
            }
        }
        "navigate" => {
            let raw_url = cmd.url.trim();
            if !raw_url.is_empty() && !is_blocked_scheme(raw_url) {
                let target = if let Some(valid_url) = sanitize_http_url(raw_url) {
                    valid_url
                } else {
                    let encoded = url_encode_query(raw_url);
                    if encoded.is_empty() {
                        return;
                    }
                    format!("https://www.youtube.com/results?search_query={encoded}")
                };
                let mut tab_id = state_rc.borrow().active_tab.clone();
                if tab_id.is_empty() {
                    tab_id = if target.contains("kick.com") { "kick".to_string() } else { "yt".to_string() };
                    {
                        let mut st = state_rc.borrow_mut();
                        st.active_tab = tab_id.clone();
                        if let Some(t) = st.tabs.get_mut(&tab_id) {
                            t.url = target.clone();
                        }
                    }
                    ensure_tab_initialized(state_rc.clone(), &tab_id);
                    layout_webviews(state_rc);
                    push_ui_state(state_rc);
                    return;
                }
                let wv_opt = {
                    let st = state_rc.borrow();
                    st.tabs.get(&tab_id).and_then(|t| t.webview.clone())
                };
                if let Some(wv) = wv_opt {
                    let h = HSTRING::from(target.as_str());
                    unsafe { let _ = wv.Navigate(&h); }
                }
            }
        }
        "set_quality" => {
            let q = sanitize_quality(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.quality_lock = q.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_js_to_tabs(state_rc, &format!(
                "window.__KICKYT_CFG__ = window.__KICKYT_CFG__ || {{}}; window.__KICKYT_CFG__.quality = '{q}';"
            ));
            push_ui_state(state_rc);
        }
        "toggle_turbo" => {
            let new_val = {
                let mut st = state_rc.borrow_mut();
                st.settings.turbo_shield = !st.settings.turbo_shield;
                save_settings(&st.base_dir, &st.settings);
                st.settings.turbo_shield
            };
            broadcast_js_to_tabs(state_rc, &format!(
                "window.__KICKYT_CFG__ = window.__KICKYT_CFG__ || {{}}; window.__KICKYT_CFG__.turbo = {}; if (document.documentElement) document.documentElement.classList.toggle('kickyt-turbo', {});",
                new_val, new_val
            ));
            push_ui_state(state_rc);
        }
        "toggle_apple" => {
            let new_val = {
                let mut st = state_rc.borrow_mut();
                st.settings.apple_theme = !st.settings.apple_theme;
                save_settings(&st.base_dir, &st.settings);
                st.settings.apple_theme
            };
            broadcast_js_to_tabs(state_rc, &format!(
                "window.__KICKYT_SET_APPLE__ && window.__KICKYT_SET_APPLE__({});",
                new_val
            ));
            push_ui_state(state_rc);
        }
        "set_clarity" => {
            let new_val = cmd.enabled;
            {
                let mut st = state_rc.borrow_mut();
                st.settings.clarity_mode = new_val;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_js_to_tabs(state_rc, &format!(
                "window.__VELOX_SET_CLARITY__ && window.__VELOX_SET_CLARITY__({});",
                new_val
            ));
            push_ui_state(state_rc);
        }
        "set_font" => {
            let f = sanitize_font(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.font_family = f.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "set_accent" => {
            let c = sanitize_color(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.accent_color = c;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "apply_theme" => {
            let f = sanitize_font(&cmd.value);
            let c = sanitize_color(&cmd.color);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.font_family = f.to_string();
                st.settings.accent_color = c;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_yt_cinema" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.yt_cinema_plus = !st.settings.yt_cinema_plus;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_yt_shorts" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.yt_hide_shorts = !st.settings.yt_hide_shorts;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_yt_comments" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.yt_hide_comments = !st.settings.yt_hide_comments;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "set_yt_rate" => {
            let r = sanitize_rate(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.yt_playback_rate = r.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_force_dark" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.force_dark = !st.settings.force_dark;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_night_light" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.night_light = !st.settings.night_light;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "set_local_addons" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.local_addons_enabled = cmd.enabled;
                if cmd.enabled {
                    let _ = fs::create_dir_all(st.base_dir.join("local_addons"));
                }
                save_settings(&st.base_dir, &st.settings);
            }
            push_ui_state(state_rc);
        }
        "open_local_addons_dir" => {
            let dir = state_rc.borrow().base_dir.join("local_addons");
            let _ = fs::create_dir_all(&dir);
            let _ = std::process::Command::new("explorer.exe").arg(&dir).spawn();
        }
        "set_ui_style" => {
            let s = sanitize_ui_style(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.ui_style = s.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            push_ui_state(state_rc);
        }
        "set_ui_radius" => {
            let r = sanitize_ui_radius(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.ui_radius = r.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            push_ui_state(state_rc);
        }
        "set_ui_density" => {
            let d = sanitize_ui_density(&cmd.value);
            {
                let mut st = state_rc.borrow_mut();
                st.settings.ui_density = d.to_string();
                save_settings(&st.base_dir, &st.settings);
            }
            push_ui_state(state_rc);
        }
        "toggle_audio_only" => {
            let new_val = {
                let mut st = state_rc.borrow_mut();
                st.audio_only = !st.audio_only;
                st.audio_only
            };
            broadcast_js_to_tabs(state_rc, &format!(
                "window.__KICKYT_SET_AUDIO_ONLY__ && window.__KICKYT_SET_AUDIO_ONLY__({});",
                new_val
            ));
            push_ui_state(state_rc);
        }
        "toggle_pip" => {
            let wv_opt = {
                let st = state_rc.borrow();
                st.tabs.get(&st.active_tab).and_then(|t| t.webview.clone())
            };
            if let Some(wv) = wv_opt {
                let js = HSTRING::from("window.__KICKYT_TOGGLE_PIP__ && window.__KICKYT_TOGGLE_PIP__();");
                unsafe { let _ = wv.ExecuteScript(&js, None); }
            }
        }
        "toggle_split" => {
            let (enabled, prim, sec) = {
                let mut st = state_rc.borrow_mut();
                st.split_enabled = !st.split_enabled;
                if st.active_tab.is_empty() {
                    st.active_tab = "kick".to_string();
                }
                if st.split_secondary == st.active_tab {
                    st.split_secondary = if st.active_tab == "kick" { "yt".into() } else { "kick".into() };
                }
                (st.split_enabled, st.active_tab.clone(), st.split_secondary.clone())
            };
            if enabled {
                ensure_tab_initialized(state_rc.clone(), &prim);
                ensure_tab_initialized(state_rc.clone(), &sec);
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_game" => {
            toggle_game_mode(state_rc);
        }
        "toggle_streamer_mode" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.streamer_mode = !st.settings.streamer_mode;
                if !st.settings.streamer_mode {
                    st.streamer_force_hide = false;
                }
                save_settings(&st.base_dir, &st.settings);
            }
            apply_streamer_shield(state_rc);
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_streamer_auto_shield" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.streamer_auto_shield = !st.settings.streamer_auto_shield;
                save_settings(&st.base_dir, &st.settings);
            }
            apply_streamer_shield(state_rc);
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_streamer_blur" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.streamer_blur_dom = !st.settings.streamer_blur_dom;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "save_sport_watchlist" => {
            {
                let mut st = state_rc.borrow_mut();
                let mut cleaned = Vec::new();
                for item in cmd.sport_watchlist {
                    let team = item.team.trim().to_string();
                    if team.is_empty() {
                        continue;
                    }
                    let url = if item.match_url.trim().is_empty() {
                        String::new()
                    } else {
                        sanitize_http_url(&item.match_url).unwrap_or_default()
                    };
                    cleaned.push(SportWatchItem { team, match_url: url });
                }
                st.settings.sport_watchlist = cleaned;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_streamer_force_hide" => {
            {
                let mut st = state_rc.borrow_mut();
                st.streamer_force_hide = !st.streamer_force_hide;
                if st.streamer_force_hide && !st.settings.streamer_mode {
                    st.settings.streamer_mode = true;
                    save_settings(&st.base_dir, &st.settings);
                }
            }
            apply_streamer_shield(state_rc);
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "move_secondary_monitor" => {
            let moved = move_to_secondary_monitor(state_rc);
            if !moved {
                let js = HSTRING::from("window.showToast && window.showToast('Tek ekran algılandı — OBS Kalkanı (yayından gizle) aktif edilebilir');");
                let st = state_rc.borrow();
                if let Some(wv) = &st.ui_top_wv {
                    unsafe { let _ = wv.ExecuteScript(&js, None); }
                }
            } else {
                let js = HSTRING::from("window.showToast && window.showToast('📺 Pencere yan ekrana taşındı');");
                let st = state_rc.borrow();
                if let Some(wv) = &st.ui_top_wv {
                    unsafe { let _ = wv.ExecuteScript(&js, None); }
                }
            }
            push_ui_state(state_rc);
        }
        "toggle_always_on_top" => {
            let (hwnd, top) = {
                let mut st = state_rc.borrow_mut();
                st.settings.always_on_top = !st.settings.always_on_top;
                let cfg_clone = st.settings.clone();
                let dir_clone = st.base_dir.clone();
                save_settings(&dir_clone, &cfg_clone);
                (st.hwnd, st.settings.always_on_top)
            };
            unsafe {
                let z = if top { HWND_TOPMOST } else { HWND_NOTOPMOST };
                let _ = SetWindowPos(
                    hwnd,
                    Some(z),
                    0,
                    0,
                    0,
                    0,
                    windows::Win32::UI::WindowsAndMessaging::SWP_NOMOVE
                        | windows::Win32::UI::WindowsAndMessaging::SWP_NOSIZE,
                );
            }
            push_ui_state(state_rc);
        }
        "toggle_tools" => {
            {
                let mut st = state_rc.borrow_mut();
                st.tools_open = !st.tools_open;
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "set_tools" => {
            {
                let mut st = state_rc.borrow_mut();
                st.tools_open = cmd.open;
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "set_modal" => {
            {
                let mut st = state_rc.borrow_mut();
                st.modal_open = cmd.open;
            }
            layout_webviews(state_rc);
        }
        "open_settings" => {
            let top_wv = {
                let mut st = state_rc.borrow_mut();
                st.ai_open = false;
                st.modal_open = true;
                st.ui_top_wv.clone()
            };
            layout_webviews(state_rc);
            push_ui_state(state_rc);
            if let Some(wv) = top_wv {
                let h = HSTRING::from("window.openSettingsModal && window.openSettingsModal(true);");
                unsafe { let _ = wv.ExecuteScript(&h, None); }
            }
        }
        "open_settings_tab" => {
            let tab_val = serde_json::to_string(&cmd.value).unwrap_or_else(|_| "\"ai\"".to_string());
            let top_wv = {
                let mut st = state_rc.borrow_mut();
                st.ai_open = false;
                st.modal_open = true;
                st.ui_top_wv.clone()
            };
            layout_webviews(state_rc);
            push_ui_state(state_rc);
            if let Some(wv) = top_wv {
                let h = HSTRING::from(format!(
                    "window.openSettingsModal && window.openSettingsModal(true); window.switchSettingsTab && window.switchSettingsTab({tab_val});"
                ));
                unsafe { let _ = wv.ExecuteScript(&h, None); }
            }
        }
        "apply_starter_packs" => {
            {
                let mut st = state_rc.borrow_mut();
                let base_ms = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis())
                    .unwrap_or(0);
                for (idx, item) in cmd.sites.into_iter().enumerate() {
                    let clean_name = item.name.trim().to_string();
                    if clean_name.is_empty() {
                        continue;
                    }
                    let Some(clean_url) = sanitize_http_url(&item.url) else {
                        continue;
                    };
                    let norm = clean_url.trim_end_matches('/').to_lowercase();
                    let exists = st
                        .settings
                        .custom_sites
                        .iter()
                        .any(|s| s.url.trim_end_matches('/').to_lowercase() == norm);
                    if exists {
                        continue;
                    }
                    let new_id = format!("site_{base_ms}_{idx}");
                    let color = sanitize_color(&item.color);
                    st.settings.custom_sites.push(CustomSite {
                        id: new_id.clone(),
                        name: clean_name,
                        url: clean_url.clone(),
                        color,
                    });
                    st.tabs.insert(
                        new_id.clone(),
                        TabState {
                            id: new_id.clone(),
                            url: clean_url,
                            is_initialized: false,
                            is_initializing: false,
                            is_navigating: false,
                            controller: None,
                            webview: None,
                        },
                    );
                    st.tab_order.push(new_id);
                }
                st.settings.onboarding_done = true;
                st.modal_open = false;
                let cfg_clone = st.settings.clone();
                let dir_clone = st.base_dir.clone();
                save_settings(&dir_clone, &cfg_clone);
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "skip_onboarding" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.onboarding_done = true;
                st.modal_open = false;
                let cfg_clone = st.settings.clone();
                let dir_clone = st.base_dir.clone();
                save_settings(&dir_clone, &cfg_clone);
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "add_site" => {
            let clean_name = cmd.name.trim().to_string();
            let Some(clean_url) = sanitize_http_url(&cmd.url) else { return; };
            if !clean_name.is_empty() {
                let ms = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_millis())
                    .unwrap_or(0);
                let new_id = format!("site_{ms}");
                let color = sanitize_color(&cmd.color);
                {
                    let mut st = state_rc.borrow_mut();
                    let cs = CustomSite {
                        id: new_id.clone(),
                        name: clean_name,
                        url: clean_url.clone(),
                        color,
                    };
                    st.settings.custom_sites.push(cs);
                    let cfg_clone = st.settings.clone();
                    let dir_clone = st.base_dir.clone();
                    save_settings(&dir_clone, &cfg_clone);

                    st.tabs.insert(
                        new_id.clone(),
                        TabState {
                            id: new_id.clone(),
                            url: clean_url,
                            is_initialized: false,
                            is_initializing: false,
                            is_navigating: false,
                            controller: None,
                            webview: None,
                        },
                    );
                    st.tab_order.push(new_id.clone());
                    st.active_tab = new_id.clone();
                    st.modal_open = false;
                }
                ensure_tab_initialized(state_rc.clone(), &new_id);
                layout_webviews(state_rc);
                push_ui_state(state_rc);
            }
        }
        "remove_site" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.custom_sites.retain(|s| s.id != cmd.id);
                let cfg_clone = st.settings.clone();
                let dir_clone = st.base_dir.clone();
                save_settings(&dir_clone, &cfg_clone);

                if let Some(mut old_tab) = st.tabs.remove(&cmd.id) {
                    if let Some(c) = old_tab.controller.take() {
                        unsafe { let _ = c.Close(); }
                    }
                }
                st.tab_order.retain(|x| x != &cmd.id);
                if st.active_tab == cmd.id {
                    st.active_tab.clear();
                }
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "open_bg_tab" => {
            spawn_temp_tab(state_rc, &cmd.url, &cmd.name, cmd.background);
        }
        "close_bg_tab" => {
            {
                let mut st = state_rc.borrow_mut();
                st.bg_tabs.retain(|s| s.id != cmd.id);
                if let Some(mut old_tab) = st.tabs.remove(&cmd.id) {
                    if let Some(c) = old_tab.controller.take() {
                        unsafe { let _ = c.Close(); }
                    }
                }
                st.tab_order.retain(|x| x != &cmd.id);
                if st.active_tab == cmd.id {
                    st.active_tab = st
                        .bg_tabs
                        .last()
                        .map(|s| s.id.clone())
                        .unwrap_or_else(|| "yt".to_string());
                }
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "extract_page_context" => {
            let (tab_wv, ui_wv) = {
                let st = state_rc.borrow();
                let active = st.active_tab.clone();
                let t_wv = st.tabs.get(&active).and_then(|t| t.webview.clone());
                (t_wv, st.ui_top_wv.clone())
            };
            let Some(ui_wv) = ui_wv else { return };
            let Some(tab_wv) = tab_wv else {
                let js = HSTRING::from("window.onPageContextExtracted && window.onPageContextExtracted(null);");
                unsafe { let _ = ui_wv.ExecuteScript(&js, None); }
                return;
            };
            let script = HSTRING::from(r#"(() => {
                const sel = (window.getSelection ? window.getSelection().toString() : '').trim();
                const mainEl = document.querySelector('article, main, [role="main"]') || document.body;
                const raw = (mainEl && mainEl.innerText ? mainEl.innerText : '').replace(/\s+\n/g, '\n').trim();
                return {
                    title: document.title || '',
                    url: location.href || '',
                    selection: sel.slice(0, 8000),
                    text: raw.slice(0, 14000)
                };
            })()"#);
            let handler = ExecuteScriptCompletedHandler::create(Box::new(move |res, result_str| {
                let payload = if res.is_ok() && !result_str.is_empty() && result_str != "null" {
                    result_str
                } else {
                    "null".to_string()
                };
                let js = HSTRING::from(format!(
                    "window.onPageContextExtracted && window.onPageContextExtracted({payload});"
                ));
                unsafe { let _ = ui_wv.ExecuteScript(&js, None); }
                Ok(())
            }));
            unsafe {
                let _ = tab_wv.ExecuteScript(&script, &handler);
            }
        }
        "open_ai_overlay" => {
            let now_open = {
                let mut st = state_rc.borrow_mut();
                if cmd.action == "toggle" && st.ai_open {
                    st.ai_open = false;
                } else {
                    st.ai_open = true;
                }
                st.ai_open
            };
            if now_open {
                ensure_ai_popup_webview(state_rc.clone());
                layout_webviews(state_rc);
                push_ui_state(state_rc);
                refresh_ai_page_context(state_rc);
                if let Some(wv) = state_rc.borrow().ui_ai_wv.clone() {
                    let h = HSTRING::from("window.focusAiExtensionInput && window.focusAiExtensionInput();");
                    unsafe { let _ = wv.ExecuteScript(&h, None); }
                }
            } else {
                layout_webviews(state_rc);
                push_ui_state(state_rc);
            }
        }
        "close_ai_overlay" => {
            {
                let mut st = state_rc.borrow_mut();
                st.ai_open = false;
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_ai_dock" => {
            {
                let mut st = state_rc.borrow_mut();
                st.ai_docked = !st.ai_docked;
                st.ai_open = true;
            }
            ensure_ai_popup_webview(state_rc.clone());
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "open_extensions_dir" => {
            let ext_sub = app_dir().join("extensions").join("velox-assistant");
            let dir = if ext_sub.exists() {
                ext_sub
            } else {
                let parent = app_dir().join("extensions");
                let _ = fs::create_dir_all(&parent);
                parent
            };
            let _ = std::process::Command::new("explorer.exe").arg(&dir).spawn();
        }
        "toggle_layout" => {
            let (mode_str, is_dock) = {
                let mut st = state_rc.borrow_mut();
                st.settings.layout_mode = if st.settings.layout_mode == "dock" {
                    "topbar".to_string()
                } else {
                    "dock".to_string()
                };
                save_settings(&st.base_dir, &st.settings);
                let dock = st.settings.layout_mode == "dock";
                (if dock { "dockbar" } else { "topbar" }, dock)
            };
            if is_dock {
                ensure_side_ui_webview(state_rc.clone());
            }
            if let Some(wv) = state_rc.borrow().ui_top_wv.clone() {
                let js = HSTRING::from(format!("window.setUiMode && window.setUiMode('{mode_str}');"));
                unsafe { let _ = wv.ExecuteScript(&js, None); }
            }
            layout_webviews(state_rc);
            push_ui_state(state_rc);
        }
        "win" => {
            let hwnd = state_rc.borrow().hwnd;
            unsafe {
                match cmd.action.as_str() {
                    "min" => { let _ = ShowWindow(hwnd, SW_MINIMIZE); }
                    "max" => {
                        if IsZoomed(hwnd).as_bool() {
                            let _ = ShowWindow(hwnd, SW_RESTORE);
                        } else {
                            let _ = ShowWindow(hwnd, SW_MAXIMIZE);
                        }
                    }
                    "close" => {
                        let _ = windows::Win32::UI::WindowsAndMessaging::DestroyWindow(hwnd);
                    }
                    "drag" => {
                        let _ = ReleaseCapture();
                        SendMessageW(hwnd, WM_NCLBUTTONDOWN, Some(WPARAM(HTCAPTION as usize)), Some(LPARAM(0)));
                    }
                    _ => {}
                }
            }
        }
        "import_browser_bookmarks" => {
            import_browser_bookmarks_cmd(&state_rc, &cmd.value);
        }
        "import_cookies_data" => {
            import_cookies_data_cmd(&state_rc, &cmd.value);
        }
        "set_zoom" => {
            let zf = cmd.value.trim().parse::<f64>().unwrap_or(1.0).clamp(0.5, 2.5);
            let ctrls: Vec<ICoreWebView2Controller> = {
                let mut st = state_rc.borrow_mut();
                st.zoom_factor = zf;
                st.settings.zoom_factor = zf;
                save_settings(&st.base_dir, &st.settings);
                st.tabs.values().filter_map(|t| t.controller.clone()).collect()
            };
            for ctrl in ctrls {
                unsafe { let _ = ctrl.SetZoomFactor(zf); }
            }
            push_ui_state(state_rc);
        }
        "toggle_tab_mute" => {
            let (active_id, muted) = {
                let mut st = state_rc.borrow_mut();
                st.tab_muted = !st.tab_muted;
                (st.active_tab.clone(), st.tab_muted)
            };
            if let Some(t) = state_rc.borrow().tabs.get(&active_id) {
                if let Some(wv) = &t.webview {
                    if let Ok(wv8) = wv.cast::<ICoreWebView2_8>() {
                        unsafe { let _ = wv8.SetIsMuted(muted); }
                    }
                }
            }
            push_ui_state(state_rc);
        }
        "exec_active_tab" => {
            let js_code = cmd.value.trim();
            if !js_code.is_empty() {
                let st = state_rc.borrow();
                if st.active_tab != "welcome" {
                    if let Some(t) = st.tabs.get(&st.active_tab) {
                        if let Some(wv) = &t.webview {
                            let h = HSTRING::from(js_code);
                            unsafe { let _ = wv.ExecuteScript(&h, None); }
                        }
                    }
                }
            }
        }
        "set_color_scheme" => {
            let is_light = cmd.value.trim().eq_ignore_ascii_case("light");
            {
                let mut st = state_rc.borrow_mut();
                st.settings.light_theme = is_light;
                if is_light {
                    st.settings.force_dark = false;
                }
                save_settings(&st.base_dir, &st.settings);
            }
            apply_color_scheme_to_all_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "toggle_helium_hardening" => {
            {
                let mut st = state_rc.borrow_mut();
                st.settings.helium_hardening = !st.settings.helium_hardening;
                save_settings(&st.base_dir, &st.settings);
            }
            broadcast_prefs_to_tabs(state_rc);
            push_ui_state(state_rc);
        }
        "capture_active_tab" => {
            capture_active_tab_png(state_rc);
        }
        "suspend_idle_tabs" => {
            let mut count = 0usize;
            {
                let st = state_rc.borrow();
                for (id, t) in &st.tabs {
                    if id.as_str() == st.active_tab.as_str()
                        || st.pip_tab.as_deref() == Some(id.as_str())
                        || (st.split_enabled && id.as_str() == st.split_secondary.as_str())
                    {
                        continue;
                    }
                    if let Some(wv) = &t.webview {
                        unsafe {
                            if let Ok(wv19) = wv.cast::<ICoreWebView2_19>() {
                                let _ = wv19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
                            }
                            if let Ok(wv3) = wv.cast::<ICoreWebView2_3>() {
                                let _ = wv3.TrySuspend(None);
                            }
                        }
                        count += 1;
                    }
                }
            }
            let js = format!("window.showToast && window.showToast('{count} arka plan sekmesi uyutuldu (RAM tasarrufu)');");
            exec_ui_js(state_rc, &js);
            push_ui_state(state_rc);
        }
        "inspect_active_tab" => {
            let st = state_rc.borrow();
            if st.active_tab != "welcome" {
                if let Some(t) = st.tabs.get(&st.active_tab) {
                    if let Some(wv) = &t.webview {
                        let js = HSTRING::from(r#"(function(){try{var d={url:location.href,title:document.title,domNodes:document.querySelectorAll('*').length,scripts:document.scripts.length,images:document.images.length,links:document.links.length,localKeys:Object.keys(localStorage||{}).length,sessionKeys:Object.keys(sessionStorage||{}).length,cookies:document.cookie?document.cookie.split(';').filter(Boolean).length:0};window.chrome&&window.chrome.webview&&window.chrome.webview.postMessage('velox:inspect_result:'+JSON.stringify(d));}catch(e){}})()"#);
                        unsafe { let _ = wv.ExecuteScript(&js, None); }
                    }
                }
            }
        }
        "deepl_grab_active_text" => {
            let st = state_rc.borrow();
            if st.active_tab != "welcome" {
                if let Some(t) = st.tabs.get(&st.active_tab) {
                    if let Some(wv) = &t.webview {
                        let js = HSTRING::from(r#"(function(){try{var sel=(window.getSelection&&window.getSelection().toString()||'').trim();var txt=sel||(document.body&&document.body.innerText||'').trim().slice(0,2500);window.chrome&&window.chrome.webview&&window.chrome.webview.postMessage('velox:deepl_grab:'+JSON.stringify({text:txt,fromSelection:!!sel}));}catch(e){}})()"#);
                        unsafe { let _ = wv.ExecuteScript(&js, None); }
                    }
                }
            } else {
                exec_ui_js(state_rc, "window.showToast && window.showToast('Metin çekmek için önce bir web sayfası açın');");
            }
        }
        "deepl_translate" => {
            let req_id = cmd.req_id;
            let text = cmd.text.trim().to_string();
            let target_lang = if cmd.target_lang.trim().is_empty() { "TR".to_string() } else { cmd.target_lang.trim().to_uppercase() };
            let source_lang = cmd.source_lang.trim().to_uppercase();
            let api_key = cmd.api_key.trim().to_string();
            let allowed_targets = ["TR","EN-US","EN-GB","DE","FR","ES","IT","RU","JA","KO","ZH","AR","PT-BR","NL","PL"];
            if text.is_empty() {
                let payload = serde_json::json!({"ok":false,"req_id":req_id,"error":"Çevrilecek metin boş."});
                exec_ui_js(state_rc, &format!("window.onVeloxDeepLResult && window.onVeloxDeepLResult({payload});"));
                return;
            }
            if text.chars().count() > 10000 {
                let payload = serde_json::json!({"ok":false,"req_id":req_id,"error":"Tek seferde en fazla 10.000 karakter çevrilebilir."});
                exec_ui_js(state_rc, &format!("window.onVeloxDeepLResult && window.onVeloxDeepLResult({payload});"));
                return;
            }
            if api_key.is_empty() || api_key.chars().any(|c| c.is_control()) {
                let payload = serde_json::json!({"ok":false,"req_id":req_id,"error":"Geçerli bir DeepL API anahtarı girilmedi."});
                exec_ui_js(state_rc, &format!("window.onVeloxDeepLResult && window.onVeloxDeepLResult({payload});"));
                return;
            }
            if !allowed_targets.contains(&target_lang.as_str()) {
                let payload = serde_json::json!({"ok":false,"req_id":req_id,"error":"Desteklenmeyen hedef dil kodu."});
                exec_ui_js(state_rc, &format!("window.onVeloxDeepLResult && window.onVeloxDeepLResult({payload});"));
                return;
            }
            let hwnd_raw = state_rc.borrow().hwnd.0 as usize;
            std::thread::spawn(move || {
                let endpoint = if api_key.ends_with(":fx") {
                    "https://api-free.deepl.com/v2/translate"
                } else {
                    "https://api.deepl.com/v2/translate"
                };
                let mut body_map = serde_json::Map::new();
                body_map.insert("text".to_string(), serde_json::json!([text]));
                body_map.insert("target_lang".to_string(), serde_json::Value::String(target_lang));
                if !source_lang.is_empty() && source_lang.len() <= 5 && source_lang.chars().all(|c| c.is_ascii_alphabetic() || c == '-') {
                    body_map.insert("source_lang".to_string(), serde_json::Value::String(source_lang));
                }
                let body_bytes = serde_json::to_vec(&serde_json::Value::Object(body_map)).unwrap_or_default();
                let auth_header = format!("Authorization: DeepL-Auth-Key {api_key}");
                let res = Command::new("curl.exe")
                    .creation_flags(0x08000000)
                    .args(["-sS", "-m", "20", "-w", "\n%{http_code}", "-X", "POST", endpoint, "-H", "Content-Type: application/json", "-H", &auth_header, "--data-binary", "@-"])
                    .stdin(Stdio::piped())
                    .stdout(Stdio::piped())
                    .stderr(Stdio::piped())
                    .spawn();
                let payload = match res {
                    Ok(mut child) => {
                        if let Some(mut stdin) = child.stdin.take() {
                            let _ = stdin.write_all(&body_bytes);
                        }
                        match child.wait_with_output() {
                            Ok(out) => {
                                let raw = String::from_utf8_lossy(&out.stdout).to_string();
                                let (json_part, code_part) = match raw.rfind('\n') {
                                    Some(idx) => (&raw[..idx], raw[idx + 1..].trim()),
                                    None => ("", raw.trim()),
                                };
                                if code_part == "200" {
                                    if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(json_part) {
                                        let tr_text = parsed.get("translations").and_then(|a| a.get(0)).and_then(|o| o.get("text")).and_then(|s| s.as_str()).unwrap_or("");
                                        let detected = parsed.get("translations").and_then(|a| a.get(0)).and_then(|o| o.get("detected_source_language")).and_then(|s| s.as_str()).unwrap_or("");
                                        serde_json::json!({"ok":true,"req_id":req_id,"text":tr_text,"detected":detected})
                                    } else {
                                        serde_json::json!({"ok":false,"req_id":req_id,"error":"DeepL yanıtı ayrıştırılamadı."})
                                    }
                                } else if code_part == "403" {
                                    serde_json::json!({"ok":false,"req_id":req_id,"error":"Geçersiz DeepL API anahtarı (HTTP 403)."})
                                } else if code_part == "456" {
                                    serde_json::json!({"ok":false,"req_id":req_id,"error":"Aylık DeepL karakter kotası doldu (HTTP 456)."})
                                } else {
                                    let err_msg = String::from_utf8_lossy(&out.stderr).trim().to_string();
                                    serde_json::json!({"ok":false,"req_id":req_id,"error":format!("DeepL hatası (HTTP {code_part}) {err_msg}")})
                                }
                            }
                            Err(e) => serde_json::json!({"ok":false,"req_id":req_id,"error":format!("Bağlantı hatası: {e}")}),
                        }
                    }
                    Err(e) => serde_json::json!({"ok":false,"req_id":req_id,"error":format!("curl.exe başlatılamadı: {e}")}),
                };
                push_deepl_js(hwnd_raw, format!("window.onVeloxDeepLResult && window.onVeloxDeepLResult({payload});"));
            });
        }
        "deepl_usage" => {
            let api_key = cmd.api_key.trim().to_string();
            if api_key.is_empty() || api_key.chars().any(|c| c.is_control()) {
                let payload = serde_json::json!({"ok":false,"error":"Geçerli API anahtarı yok."});
                exec_ui_js(state_rc, &format!("window.onVeloxDeepLUsage && window.onVeloxDeepLUsage({payload});"));
                return;
            }
            let hwnd_raw = state_rc.borrow().hwnd.0 as usize;
            std::thread::spawn(move || {
                let endpoint = if api_key.ends_with(":fx") {
                    "https://api-free.deepl.com/v2/usage"
                } else {
                    "https://api.deepl.com/v2/usage"
                };
                let auth_header = format!("Authorization: DeepL-Auth-Key {api_key}");
                let out = Command::new("curl.exe")
                    .creation_flags(0x08000000)
                    .args(["-sS", "-m", "15", "-w", "\n%{http_code}", endpoint, "-H", &auth_header])
                    .output();
                let payload = match out {
                    Ok(o) => {
                        let raw = String::from_utf8_lossy(&o.stdout).to_string();
                        let (json_part, code_part) = match raw.rfind('\n') {
                            Some(idx) => (&raw[..idx], raw[idx + 1..].trim()),
                            None => ("", raw.trim()),
                        };
                        if code_part == "200" {
                            if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(json_part) {
                                let cnt = parsed.get("character_count").and_then(|x| x.as_u64()).unwrap_or(0);
                                let lim = parsed.get("character_limit").and_then(|x| x.as_u64()).unwrap_or(500000);
                                serde_json::json!({"ok":true,"character_count":cnt,"character_limit":lim})
                            } else {
                                serde_json::json!({"ok":false,"error":"Kota yanıtı okunamadı."})
                            }
                        } else {
                            serde_json::json!({"ok":false,"error":format!("Kota kontrolü başarısız (HTTP {code_part}).")})
                        }
                    }
                    Err(e) => serde_json::json!({"ok":false,"error":format!("Bağlantı hatası: {e}")}),
                };
                push_deepl_js(hwnd_raw, format!("window.onVeloxDeepLUsage && window.onVeloxDeepLUsage({payload});"));
            });
        }
        "bw_status" => {
            let port = if cmd.port >= 1024 { cmd.port } else { 8087 };
            let hwnd_raw = state_rc.borrow().hwnd.0 as usize;
            std::thread::spawn(move || {
                let endpoint = format!("http://127.0.0.1:{port}/status");
                let out = Command::new("curl.exe")
                    .creation_flags(0x08000000)
                    .args(["-sS", "-m", "5", &endpoint])
                    .output();
                let payload = match out {
                    Ok(o) if o.status.success() => {
                        let raw = String::from_utf8_lossy(&o.stdout).to_string();
                        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) {
                            let tpl = parsed.get("data").and_then(|d| d.get("template"));
                            let status = tpl.and_then(|t| t.get("status")).and_then(|s| s.as_str()).unwrap_or("unknown");
                            let email = tpl.and_then(|t| t.get("userEmail")).and_then(|s| s.as_str()).unwrap_or("");
                            serde_json::json!({"ok":true,"status":status,"email":email,"port":port})
                        } else {
                            serde_json::json!({"ok":false,"error":"bw serve yanıtı okunamadı"})
                        }
                    }
                    _ => serde_json::json!({"ok":false,"error":"Yerel Bitwarden CLI (bw serve) çalışmıyor"}),
                };
                push_deepl_js(hwnd_raw, format!("window.onVeloxBwStatus && window.onVeloxBwStatus({payload});"));
            });
        }
        "bw_search" => {
            let port = if cmd.port >= 1024 { cmd.port } else { 8087 };
            let q: String = cmd.value.trim().chars().filter(|c| !c.is_control()).take(120).collect();
            let hwnd_raw = state_rc.borrow().hwnd.0 as usize;
            std::thread::spawn(move || {
                let endpoint = format!("http://127.0.0.1:{port}/list/object/items");
                let mut cmd_exec = Command::new("curl.exe");
                cmd_exec.creation_flags(0x08000000).args(["-sS", "-m", "6", "--get", &endpoint]);
                if !q.is_empty() {
                    cmd_exec.args(["--data-urlencode", &format!("search={q}")]);
                }
                let payload = match cmd_exec.output() {
                    Ok(o) if o.status.success() => {
                        let raw = String::from_utf8_lossy(&o.stdout).to_string();
                        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&raw) {
                            let mut items = Vec::new();
                            if let Some(arr) = parsed.get("data").and_then(|d| d.get("data")).and_then(|a| a.as_array()) {
                                for it in arr {
                                    if it.get("type").and_then(|t| t.as_u64()) != Some(1) { continue; }
                                    let id = it.get("id").and_then(|s| s.as_str()).unwrap_or("");
                                    let name = it.get("name").and_then(|s| s.as_str()).unwrap_or("Hesap");
                                    let login = it.get("login");
                                    let user = login.and_then(|l| l.get("username")).and_then(|s| s.as_str()).unwrap_or("");
                                    let pass = login.and_then(|l| l.get("password")).and_then(|s| s.as_str()).unwrap_or("");
                                    let uri = login.and_then(|l| l.get("uris")).and_then(|u| u.get(0)).and_then(|o| o.get("uri")).and_then(|s| s.as_str()).unwrap_or("");
                                    items.push(serde_json::json!({"id":id,"name":name,"username":user,"password":pass,"uri":uri}));
                                    if items.len() >= 15 { break; }
                                }
                            }
                            serde_json::json!({"ok":true,"items":items})
                        } else {
                            serde_json::json!({"ok":false,"error":"Kasa yanıtı ayrıştırılamadı."})
                        }
                    }
                    _ => serde_json::json!({"ok":false,"error":"Yerel Bitwarden CLI (bw serve) erişilemiyor."}),
                };
                push_deepl_js(hwnd_raw, format!("window.onVeloxBwItems && window.onVeloxBwItems({payload});"));
            });
        }
        "bw_autofill" => {
            let st = state_rc.borrow();
            if st.active_tab != "welcome" {
                if let Some(t) = st.tabs.get(&st.active_tab) {
                    if let Some(wv) = &t.webview {
                        let u_json = serde_json::to_string(&cmd.username).unwrap_or_else(|_| "\"\"".to_string());
                        let p_json = serde_json::to_string(&cmd.password).unwrap_or_else(|_| "\"\"".to_string());
                        let js_str = format!(
                            r#"(function(){{try{{var u={u_json},p={p_json};var setter=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;function fill(el,val){{if(!el||!val)return false;el.focus();setter.call(el,val);el.dispatchEvent(new Event('input',{{bubbles:true}}));el.dispatchEvent(new Event('change',{{bubbles:true}}));return true;}}var pEl=document.querySelector('input[type="password"]:not([disabled])');var uEl=document.querySelector('input[type="email"]:not([disabled]),input[autocomplete*="username"]:not([disabled]),input[name*="user"]:not([disabled]),input[name*="mail"]:not([disabled]),input[type="text"]:not([disabled])');var okP=fill(pEl,p);var okU=fill(uEl,u);if(okP||okU){{}}}}catch(e){{}}}})()"#
                        );
                        let h = HSTRING::from(js_str);
                        unsafe { let _ = wv.ExecuteScript(&h, None); }
                        exec_ui_js(state_rc, "window.showToast && window.showToast('Bitwarden alanları aktif sayfaya dolduruldu');");
                    }
                }
            } else {
                exec_ui_js(state_rc, "window.showToast && window.showToast('Önce giriş yapacağınız siteyi açın');");
            }
        }
        _ => {}
    }
}

fn exec_ui_js(state_rc: &Rc<RefCell<AppState>>, js: &str) {
    let h = HSTRING::from(js);
    let st = state_rc.borrow();
    if let Some(wv) = &st.ui_top_wv {
        unsafe { let _ = wv.ExecuteScript(&h, None); }
    }
    if let Some(wv) = &st.ui_side_wv {
        unsafe { let _ = wv.ExecuteScript(&h, None); }
    }
}

fn send_import_status(state_rc: &Rc<RefCell<AppState>>, ok: bool, msg: &str) {
    let msg_json = serde_json::to_string(msg).unwrap_or_else(|_| "\"\"".to_string());
    let js = format!("window.onImportStatus && window.onImportStatus({ok}, {msg_json});");
    exec_ui_js(state_rc, &js);
}

fn collect_bookmarks_from_json(val: &serde_json::Value, out: &mut Vec<(String, String)>, limit: usize) {
    if out.len() >= limit {
        return;
    }
    if let Some(obj) = val.as_object() {
        let typ = obj.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if typ == "url" {
            let name = obj.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
            let url = obj.get("url").and_then(|v| v.as_str()).unwrap_or("").trim();
            if let Some(clean_url) = sanitize_http_url(url) {
                let label = if name.is_empty() {
                    clean_url.chars().take(24).collect::<String>()
                } else {
                    name.chars().take(28).collect::<String>()
                };
                out.push((label, clean_url));
            }
            return;
        }
        if let Some(children) = obj.get("children").and_then(|v| v.as_array()) {
            for ch in children {
                if out.len() >= limit {
                    break;
                }
                collect_bookmarks_from_json(ch, out, limit);
            }
        }
    }
}

fn import_browser_bookmarks_cmd(state_rc: &Rc<RefCell<AppState>>, browser: &str) {
    let local_app_data = match std::env::var("LOCALAPPDATA") {
        Ok(v) if !v.trim().is_empty() => PathBuf::from(v),
        _ => {
            send_import_status(state_rc, false, "LOCALAPPDATA ortam değişkeni okunamadı.");
            return;
        }
    };
    let (label, rel_path) = match browser.trim().to_ascii_lowercase().as_str() {
        "chrome" => ("Google Chrome", r"Google\Chrome\User Data\Default\Bookmarks"),
        "edge" => ("Microsoft Edge", r"Microsoft\Edge\User Data\Default\Bookmarks"),
        "brave" => ("Brave", r"BraveSoftware\Brave-Browser\User Data\Default\Bookmarks"),
        _ => {
            send_import_status(state_rc, false, "Desteklenmeyen tarayıcı seçimi.");
            return;
        }
    };
    let bm_path = local_app_data.join(rel_path);
    let raw = match std::fs::read_to_string(&bm_path) {
        Ok(s) => s,
        Err(_) => {
            send_import_status(state_rc, false, &format!("{label} yer imi dosyası bulunamadı (Default profil)."));
            return;
        }
    };
    let json: serde_json::Value = match serde_json::from_str(&raw) {
        Ok(v) => v,
        Err(_) => {
            send_import_status(state_rc, false, &format!("{label} yer imi dosyası okunamadı."));
            return;
        }
    };
    let mut found = Vec::new();
    if let Some(bar) = json.pointer("/roots/bookmark_bar") {
        collect_bookmarks_from_json(bar, &mut found, 12);
    }
    if found.len() < 12 {
        if let Some(other) = json.pointer("/roots/other") {
            collect_bookmarks_from_json(other, &mut found, 12);
        }
    }
    if found.is_empty() {
        send_import_status(state_rc, false, &format!("{label} yer imi çubuğunda aktarılacak adres bulunamadı."));
        return;
    }

    let palette = ["#0a84ff", "#10b981", "#f59e0b", "#8b5cf6", "#ec4899", "#06b6d4"];
    let mut added = 0usize;
    {
        let mut st = state_rc.borrow_mut();
        let ms = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0);
        for (idx, (name, url)) in found.into_iter().enumerate() {
            if st.settings.custom_sites.iter().any(|s| s.url.eq_ignore_ascii_case(&url)) {
                continue;
            }
            let new_id = format!("bm_{ms}_{idx}");
            let color = palette[idx % palette.len()].to_string();
            st.settings.custom_sites.push(CustomSite {
                id: new_id.clone(),
                name,
                url: url.clone(),
                color,
            });
            st.tabs.insert(
                new_id.clone(),
                TabState {
                    id: new_id.clone(),
                    url,
                    is_initialized: false,
                    is_initializing: false,
                    is_navigating: false,
                    controller: None,
                    webview: None,
                },
            );
            st.tab_order.push(new_id);
            added += 1;
        }
        if added > 0 {
            save_settings(&st.base_dir, &st.settings);
        }
    }
    layout_webviews(state_rc);
    push_ui_state(state_rc);
    if added > 0 {
        send_import_status(state_rc, true, &format!("{label}: {added} yer imi Velox sekmelerine eklendi."));
    } else {
        send_import_status(state_rc, true, &format!("{label} yer imleriniz zaten Velox içinde kayıtlı."));
    }
}

struct ImportedCookie {
    name: String,
    value: String,
    domain: String,
    path: String,
    secure: bool,
    http_only: bool,
    expires: Option<f64>,
}

fn parse_cookies_payload(raw: &str) -> Vec<ImportedCookie> {
    let trimmed = raw.trim();
    let mut out = Vec::new();
    if trimmed.is_empty() {
        return out;
    }
    if trimmed.starts_with('[') || trimmed.starts_with('{') {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
            let arr = if let Some(a) = val.as_array() {
                Some(a.clone())
            } else {
                val.get("cookies").and_then(|v| v.as_array()).cloned()
            };
            if let Some(items) = arr {
                for item in items {
                    let name = item.get("name").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                    let value = item.get("value").and_then(|v| v.as_str()).unwrap_or("").to_string();
                    let domain = item.get("domain").and_then(|v| v.as_str()).unwrap_or("").trim().to_string();
                    let path = item.get("path").and_then(|v| v.as_str()).unwrap_or("/").trim().to_string();
                    let secure = item.get("secure").and_then(|v| v.as_bool()).unwrap_or(false);
                    let http_only = item.get("httpOnly").or_else(|| item.get("http_only")).and_then(|v| v.as_bool()).unwrap_or(false);
                    let expires = item.get("expirationDate").or_else(|| item.get("expires")).and_then(|v| v.as_f64());
                    if !name.is_empty() && !domain.is_empty() {
                        out.push(ImportedCookie {
                            name,
                            value,
                            domain,
                            path: if path.is_empty() { "/".to_string() } else { path },
                            secure,
                            http_only,
                            expires,
                        });
                    }
                    if out.len() >= 500 {
                        break;
                    }
                }
                return out;
            }
        }
    }

    for line in trimmed.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with('#') {
            continue;
        }
        let cols: Vec<&str> = l.split('\t').collect();
        if cols.len() < 7 {
            continue;
        }
        let domain = cols[0].trim().to_string();
        let path = cols[2].trim().to_string();
        let secure = cols[3].trim().eq_ignore_ascii_case("TRUE");
        let expires = cols[4].trim().parse::<f64>().ok().filter(|v| *v > 0.0);
        let name = cols[5].trim().to_string();
        let value = cols[6].to_string();
        if !name.is_empty() && !domain.is_empty() {
            out.push(ImportedCookie {
                name,
                value,
                domain,
                path: if path.is_empty() { "/".to_string() } else { path },
                secure,
                http_only: false,
                expires,
            });
        }
        if out.len() >= 500 {
            break;
        }
    }
    out
}

fn import_cookies_data_cmd(state_rc: &Rc<RefCell<AppState>>, raw: &str) {
    let cookies = parse_cookies_payload(raw);
    if cookies.is_empty() {
        send_import_status(state_rc, false, "Geçerli çerez bulunamadı (.json veya Netscape .txt seçin).");
        return;
    }
    let wv_opt = {
        let st = state_rc.borrow();
        st.ui_top_wv.clone().or_else(|| st.ui_side_wv.clone())
    };
    let Some(base_wv) = wv_opt else {
        send_import_status(state_rc, false, "WebView2 çerez yöneticisi henüz hazır değil.");
        return;
    };
    let Ok(wv2) = base_wv.cast::<ICoreWebView2_2>() else {
        send_import_status(state_rc, false, "ICoreWebView2_2 arayüzü alınamadı.");
        return;
    };
    let Ok(cm) = (unsafe { wv2.CookieManager() }) else {
        send_import_status(state_rc, false, "CookieManager erişimi açılamadı.");
        return;
    };

    let mut ok_count = 0usize;
    for c in cookies {
        let h_name = HSTRING::from(c.name.as_str());
        let h_val = HSTRING::from(c.value.as_str());
        let h_dom = HSTRING::from(c.domain.as_str());
        let h_path = HSTRING::from(c.path.as_str());
        unsafe {
            if let Ok(cookie) = cm.CreateCookie(
                PCWSTR(h_name.as_ptr()),
                PCWSTR(h_val.as_ptr()),
                PCWSTR(h_dom.as_ptr()),
                PCWSTR(h_path.as_ptr()),
            ) {
                let _ = cookie.SetIsSecure(c.secure);
                let _ = cookie.SetIsHttpOnly(c.http_only);
                if let Some(exp) = c.expires {
                    if exp > 0.0 {
                        let _ = cookie.SetExpires(exp);
                    }
                }
                if cm.AddOrUpdateCookie(&cookie).is_ok() {
                    ok_count += 1;
                }
            }
        }
    }
    send_import_status(
        state_rc,
        ok_count > 0,
        &format!("{ok_count} çerez ortak Velox profiline aktarıldı. Açık sekmeyi yenileyebilirsiniz."),
    );
}

fn broadcast_js_to_tabs(state_rc: &Rc<RefCell<AppState>>, js: &str) {
    let h = HSTRING::from(js);
    let st = state_rc.borrow();
    for t in st.tabs.values() {
        if let Some(wv) = &t.webview {
            unsafe { let _ = wv.ExecuteScript(&h, None); }
        }
    }
}

fn broadcast_prefs_to_tabs(state_rc: &Rc<RefCell<AppState>>) {
    let cfg_json = {
        let st = state_rc.borrow();
        build_prefs_json(&st.settings)
    };
    broadcast_js_to_tabs(
        state_rc,
        &format!("window.__VELOX_UPDATE_PREFS__ && window.__VELOX_UPDATE_PREFS__({cfg_json});"),
    );
}

fn apply_color_scheme_to_webview(wv: &ICoreWebView2, light: bool) {
    unsafe {
        if let Ok(wv13) = wv.cast::<ICoreWebView2_13>() {
            if let Ok(profile) = wv13.Profile() {
                let scheme = if light {
                    COREWEBVIEW2_PREFERRED_COLOR_SCHEME_LIGHT
                } else {
                    COREWEBVIEW2_PREFERRED_COLOR_SCHEME_DARK
                };
                let _ = profile.SetPreferredColorScheme(scheme);
            }
        }
    }
}

fn apply_color_scheme_to_all_tabs(state_rc: &Rc<RefCell<AppState>>) {
    let (light, webviews) = {
        let st = state_rc.borrow();
        let wvs: Vec<ICoreWebView2> = st.tabs.values().filter_map(|t| t.webview.clone()).collect();
        (st.settings.light_theme, wvs)
    };
    for wv in webviews {
        apply_color_scheme_to_webview(&wv, light);
    }
    broadcast_prefs_to_tabs(state_rc);
}

fn capture_active_tab_png(state_rc: &Rc<RefCell<AppState>>) {
    let (wv_opt, cap_dir) = {
        let st = state_rc.borrow();
        let wv = if st.active_tab == "welcome" {
            None
        } else {
            st.tabs.get(&st.active_tab).and_then(|t| t.webview.clone())
        };
        (wv, st.base_dir.join("captures"))
    };
    let Some(wv) = wv_opt else {
        exec_ui_js(state_rc, "window.showToast && window.showToast('Ekran görüntüsü için önce bir web sekmesi açın');");
        return;
    };
    let _ = fs::create_dir_all(&cap_dir);
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let out_path = cap_dir.join(format!("velox_capture_{ts}.png"));
    let out_h = HSTRING::from(out_path.to_string_lossy().as_ref());
    let st_cb = state_rc.clone();
    let out_disp = out_path.file_name().and_then(|n| n.to_str()).unwrap_or("capture.png").to_string();
    unsafe {
        if let Ok(stream) = SHCreateStreamOnFileEx(
            &out_h,
            (STGM_CREATE | STGM_WRITE | STGM_SHARE_DENY_NONE).0,
            0,
            true,
            None,
        ) {
            let handler = CapturePreviewCompletedHandler::create(Box::new(move |res| {
                if res.is_ok() {
                    let js = format!("window.showToast && window.showToast('Ekran yakalandı: captures/{out_disp}');");
                    exec_ui_js(&st_cb, &js);
                } else {
                    exec_ui_js(&st_cb, "window.showToast && window.showToast('Ekran yakalama başarısız oldu');");
                }
                Ok(())
            }));
            let _ = wv.CapturePreview(
                COREWEBVIEW2_CAPTURE_PREVIEW_IMAGE_FORMAT_PNG,
                &stream,
                &handler,
            );
        }
    }
}

fn toggle_game_mode(state_rc: &Rc<RefCell<AppState>>) {
    let mut st = state_rc.borrow_mut();
    let hwnd = st.hwnd;
    st.game_mode = !st.game_mode;
    unsafe {
        if st.game_mode {
            let mut r = RECT::default();
            let _ = GetWindowRect(hwnd, &mut r);
            st.saved_bounds = r;
            st.saved_maximized = IsZoomed(hwnd).as_bool();

            let hmon = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            let mut mi = MONITORINFO {
                cbSize: std::mem::size_of::<MONITORINFO>() as u32,
                ..Default::default()
            };
            if GetMonitorInfoW(hmon, &mut mi).as_bool() {
                let mr = mi.rcMonitor;
                let _ = SetWindowPos(
                    hwnd,
                    Some(HWND_TOPMOST),
                    mr.left,
                    mr.top,
                    mr.right - mr.left,
                    mr.bottom - mr.top,
                    SWP_FRAMECHANGED,
                );
            }
        } else {
            let _ = SetWindowPos(
                hwnd,
                Some(HWND_NOTOPMOST),
                st.saved_bounds.left,
                st.saved_bounds.top,
                st.saved_bounds.right - st.saved_bounds.left,
                st.saved_bounds.bottom - st.saved_bounds.top,
                SWP_FRAMECHANGED,
            );
            if st.saved_maximized {
                let _ = ShowWindow(hwnd, SW_MAXIMIZE);
            }
        }
    }
    drop(st);
    layout_webviews(state_rc);
    push_ui_state(state_rc);
}

fn layout_webviews(state_rc: &Rc<RefCell<AppState>>) {
    let st = state_rc.borrow();
    let mut rc = RECT::default();
    unsafe {
        if GetClientRect(st.hwnd, &mut rc).is_err() {
            return;
        }
    }
    let w = (rc.right - rc.left).max(100);
    let h = (rc.bottom - rc.top).max(100);

    let is_dock = st.settings.layout_mode == "dock";
    let base_top_h = if is_dock { 38 } else { 52 };
    let top_h = if st.game_mode {
        0
    } else if st.tools_open {
        (base_top_h + 495).min((h * 62) / 100).max(base_top_h + 260)
    } else {
        base_top_h
    };
    let side_w = if st.game_mode { 0 } else if is_dock { 68 } else { 0 };

    unsafe {
        if let Some(ctrl) = &st.ui_top_ctrl {
            let _ = ctrl.SetIsVisible(top_h > 0);
            if top_h > 0 {
                let ui_bottom = if st.active_tab.is_empty() || st.modal_open { h } else { top_h };
                let _ = ctrl.SetBounds(RECT { left: 0, top: 0, right: w, bottom: ui_bottom });
            }
        }
        if let Some(ctrl) = &st.ui_side_ctrl {
            let show_side = side_w > 0 && !st.modal_open;
            let _ = ctrl.SetIsVisible(show_side);
            if show_side {
                let _ = ctrl.SetBounds(RECT { left: 0, top: top_h, right: side_w, bottom: h });
            }
        }

        let ai_side_reserve = if st.ai_open && st.ai_docked && !st.modal_open && !st.game_mode {
            404.min((w - side_w - 220).max(0))
        } else {
            0
        };
        let content_x = side_w;
        let content_y = top_h;
        let right_edge = (w - ai_side_reserve).max(content_x + 50);
        let content_w = (right_edge - content_x).max(50);

        for (id, t) in &st.tabs {
            let Some(ctrl) = &t.controller else { continue };
            let mut visible = false;
            if st.split_enabled {
                if id == &st.active_tab {
                    let mid = content_x + content_w / 2;
                    let _ = ctrl.SetBounds(RECT { left: content_x, top: content_y, right: mid - 2, bottom: h });
                    visible = true;
                } else if id == &st.split_secondary {
                    let mid = content_x + content_w / 2;
                    let _ = ctrl.SetBounds(RECT { left: mid + 2, top: content_y, right: right_edge, bottom: h });
                    visible = true;
                }
            } else if id == &st.active_tab {
                let _ = ctrl.SetBounds(RECT { left: content_x, top: content_y, right: right_edge, bottom: h });
                visible = true;
            }

            if !st.modal_open && visible {
                if let Some(wv) = &t.webview {
                    if let Ok(wv19) = wv.cast::<ICoreWebView2_19>() {
                        let _ = wv19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
                    }
                    if let Ok(wv3) = wv.cast::<ICoreWebView2_3>() {
                        let _ = wv3.Resume();
                    }
                }
                let _ = ctrl.SetIsVisible(true);
            } else if !st.modal_open && st.pip_tab.as_deref() == Some(id.as_str()) {
                // PiP aktif sekmede DirectComposition yuzeyi ve MSE akisi kopmasin diye kucuk canli alan tut
                let _ = ctrl.SetBounds(RECT {
                    left: content_x,
                    top: content_y,
                    right: content_x + 2,
                    bottom: content_y + 2,
                });
                if let Some(wv) = &t.webview {
                    if let Ok(wv19) = wv.cast::<ICoreWebView2_19>() {
                        let _ = wv19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL);
                    }
                    if let Ok(wv3) = wv.cast::<ICoreWebView2_3>() {
                        let _ = wv3.Resume();
                    }
                }
                let _ = ctrl.SetIsVisible(true);
            } else {
                let _ = ctrl.SetIsVisible(false);
                if !st.modal_open {
                    if let Some(wv) = &t.webview {
                        if let Ok(wv19) = wv.cast::<ICoreWebView2_19>() {
                            let _ = wv19.SetMemoryUsageTargetLevel(COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW);
                        }
                        if let Ok(wv3) = wv.cast::<ICoreWebView2_3>() {
                            let _ = wv3.TrySuspend(None);
                        }
                    }
                }
            }
        }

        if st.ai_hwnd.0 as usize != 0 {
            let show_ai = st.ai_open && !st.game_mode && !IsIconic(st.hwnd).as_bool();
            if show_ai {
                let (rel_x, rel_y, pop_w, pop_h) = if st.ai_docked {
                    let dw = 404.min((w - side_w - 160).max(300));
                    let dh = (h - top_h).max(240);
                    ((w - dw).max(0), top_h, dw, dh)
                } else {
                    let pw = 416.min((w - 20).max(310));
                    let ph = 568.min((h - top_h - 16).max(320));
                    ((w - pw - 12).max(6), top_h + 6, pw, ph)
                };
                let mut pt = POINT { x: rel_x, y: rel_y };
                let _ = ClientToScreen(st.hwnd, &mut pt);
                let _ = SetWindowPos(
                    st.ai_hwnd,
                    None,
                    pt.x,
                    pt.y,
                    pop_w,
                    pop_h,
                    SWP_NOZORDER | SWP_NOACTIVATE,
                );
                if let Some(ctrl) = &st.ui_ai_ctrl {
                    let _ = ctrl.SetBounds(RECT { left: 0, top: 0, right: pop_w, bottom: pop_h });
                    let _ = ctrl.SetIsVisible(true);
                }
                let _ = ShowWindow(st.ai_hwnd, SW_SHOWNOACTIVATE);
            } else {
                if let Some(ctrl) = &st.ui_ai_ctrl {
                    let _ = ctrl.SetIsVisible(false);
                }
                let _ = ShowWindow(st.ai_hwnd, SW_HIDE);
            }
        }
    }
}

fn push_stats_only(state_rc: &Rc<RefCell<AppState>>) {
    let mut st = state_rc.borrow_mut();
    if st.game_mode {
        return;
    }
    let (cpu, _ram_pct, ram_gb) = st.cpu_mon.sample();
    let js = HSTRING::from(format!("window.updateStats && window.updateStats({cpu}, {ram_gb});"));
    if let Some(wv) = &st.ui_top_wv {
        unsafe { let _ = wv.ExecuteScript(&js, None); }
    }
    if st.settings.layout_mode == "dock" {
        if let Some(wv) = &st.ui_side_wv {
            unsafe { let _ = wv.ExecuteScript(&js, None); }
        }
    }
}

fn push_ui_state(state_rc: &Rc<RefCell<AppState>>) {
    let mut st = state_rc.borrow_mut();
    let (cpu, ram_pct, ram_gb) = st.cpu_mon.sample();
    let url = st
        .tabs
        .get(&st.active_tab)
        .map(|t| t.url.clone())
        .unwrap_or_default();

    let suspended_tabs = st.tabs.iter().filter(|(id, t)| {
        t.is_initialized && id.as_str() != st.active_tab.as_str() && st.pip_tab.as_deref() != Some(id.as_str()) && (!st.split_enabled || id.as_str() != st.split_secondary.as_str())
    }).count();

    let json = serde_json::json!({
        "activeTab": st.active_tab,
        "url": url,
        "quality": st.settings.quality_lock,
        "turbo": st.settings.turbo_shield,
        "appleTheme": st.settings.apple_theme,
        "clarityMode": st.settings.clarity_mode,
        "fontFamily": sanitize_font(&st.settings.font_family),
        "accentColor": sanitize_color(&st.settings.accent_color),
        "ytCinemaPlus": st.settings.yt_cinema_plus,
        "ytHideShorts": st.settings.yt_hide_shorts,
        "ytHideComments": st.settings.yt_hide_comments,
        "ytPlaybackRate": sanitize_rate(&st.settings.yt_playback_rate),
        "forceDark": st.settings.force_dark,
        "nightLight": st.settings.night_light,
        "lightTheme": st.settings.light_theme,
        "heliumHardening": st.settings.helium_hardening,
        "streamerMode": st.settings.streamer_mode,
        "streamerAutoShield": st.settings.streamer_auto_shield,
        "streamerBlurDom": st.settings.streamer_blur_dom,
        "streamerForceHide": st.streamer_force_hide,
        "streamerShieldActive": st.streamer_shield_active,
        "streamerSensitiveActive": st.streamer_sensitive_active || is_sensitive_url(&url),
        "monitorCount": get_all_monitors().len(),
        "sportWatchlist": st.settings.sport_watchlist,
        "localAddonsEnabled": st.settings.local_addons_enabled,
        "uiStyle": sanitize_ui_style(&st.settings.ui_style),
        "uiRadius": sanitize_ui_radius(&st.settings.ui_radius),
        "uiDensity": sanitize_ui_density(&st.settings.ui_density),
        "onboardingDone": st.settings.onboarding_done,
        "split": st.split_enabled,
        "game": st.game_mode,
        "audioOnly": st.audio_only,
        "alwaysOnTop": st.settings.always_on_top,
        "toolsOpen": st.tools_open,
        "aiOpen": st.ai_open,
        "aiDocked": st.ai_docked,
        "customSites": st.settings.custom_sites,
        "bgTabs": st.bg_tabs,
        "layout": st.settings.layout_mode,
        "cpu": cpu,
        "ramPct": ram_pct,
        "ramGb": ram_gb,
        "zoomFactor": st.zoom_factor,
        "tabMuted": st.tab_muted,
        "suspendedTabs": suspended_tabs,
    })
    .to_string();

    let js = HSTRING::from(format!("window.updateUiState && window.updateUiState({json});"));
    if let Some(wv) = &st.ui_top_wv {
        unsafe { let _ = wv.ExecuteScript(&js, None); }
    }
    if let Some(wv) = &st.ui_side_wv {
        unsafe { let _ = wv.ExecuteScript(&js, None); }
    }
    if let Some(wv) = &st.ui_ai_wv {
        unsafe { let _ = wv.ExecuteScript(&js, None); }
    }
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}
