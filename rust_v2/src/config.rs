use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct SportWatchItem {
    pub team: String,
    #[serde(default)]
    pub match_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct CustomSite {
    pub id: String,
    pub name: String,
    pub url: String,
    #[serde(default = "default_site_color")]
    pub color: String,
}

fn default_site_color() -> String { "#0a84ff".to_string() }

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "PascalCase")]
pub struct AppSettings {
    #[serde(default = "default_quality")]
    pub quality_lock: String,
    #[serde(default = "default_true")]
    pub turbo_shield: bool,
    #[serde(default = "default_true")]
    pub apple_theme: bool,
    #[serde(default = "default_layout")]
    pub layout_mode: String, // "topbar" or "dock"
    #[serde(default)]
    pub always_on_top: bool,
    #[serde(default)]
    pub onboarding_done: bool,
    #[serde(default)]
    pub clarity_mode: bool,
    #[serde(default = "default_font")]
    pub font_family: String,
    #[serde(default = "default_site_color")]
    pub accent_color: String,
    #[serde(default)]
    pub yt_cinema_plus: bool,
    #[serde(default)]
    pub yt_hide_shorts: bool,
    #[serde(default)]
    pub yt_hide_comments: bool,
    #[serde(default = "default_rate")]
    pub yt_playback_rate: String,
    #[serde(default)]
    pub force_dark: bool,
    #[serde(default)]
    pub night_light: bool,
    #[serde(default)]
    pub local_addons_enabled: bool,
    #[serde(default = "default_ui_style")]
    pub ui_style: String,
    #[serde(default = "default_ui_radius")]
    pub ui_radius: String,
    #[serde(default = "default_ui_density")]
    pub ui_density: String,
    #[serde(default = "default_neg_one")]
    pub window_x: i32,
    #[serde(default = "default_neg_one")]
    pub window_y: i32,
    #[serde(default = "default_width")]
    pub window_w: i32,
    #[serde(default = "default_height")]
    pub window_h: i32,
    #[serde(default = "default_true")]
    pub window_maximized: bool,
    #[serde(default = "default_kick_url")]
    pub last_kick_url: String,
    #[serde(default = "default_yt_url")]
    pub last_you_tube_url: String,
    #[serde(default)]
    pub custom_sites: Vec<CustomSite>,
    #[serde(default)]
    pub streamer_mode: bool,
    #[serde(default = "default_true")]
    pub streamer_auto_shield: bool,
    #[serde(default = "default_true")]
    pub streamer_blur_dom: bool,
    #[serde(default)]
    pub sport_watchlist: Vec<SportWatchItem>,
    #[serde(default)]
    pub light_theme: bool,
    #[serde(default)]
    pub helium_hardening: bool,
    #[serde(default = "default_zoom_factor")]
    pub zoom_factor: f64,
}

fn default_quality() -> String { "max".to_string() }
fn default_font() -> String { "system".to_string() }
fn default_rate() -> String { "1.0".to_string() }
fn default_ui_style() -> String { "macos".to_string() }
fn default_ui_radius() -> String { "standard".to_string() }
fn default_ui_density() -> String { "normal".to_string() }
fn default_true() -> bool { true }
fn default_layout() -> String { "topbar".to_string() }
fn default_neg_one() -> i32 { -1 }
fn default_width() -> i32 { 1600 }
fn default_height() -> i32 { 940 }
fn default_kick_url() -> String { "https://kick.com".to_string() }
fn default_yt_url() -> String { "https://www.youtube.com".to_string() }
fn default_zoom_factor() -> f64 { 1.0 }

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            quality_lock: default_quality(),
            turbo_shield: true,
            apple_theme: true,
            layout_mode: default_layout(),
            always_on_top: false,
            onboarding_done: false,
            clarity_mode: false,
            font_family: default_font(),
            accent_color: default_site_color(),
            yt_cinema_plus: false,
            yt_hide_shorts: false,
            yt_hide_comments: false,
            yt_playback_rate: default_rate(),
            force_dark: false,
            night_light: false,
            local_addons_enabled: false,
            ui_style: default_ui_style(),
            ui_radius: default_ui_radius(),
            ui_density: default_ui_density(),
            window_x: -1,
            window_y: -1,
            window_w: 1600,
            window_h: 940,
            window_maximized: true,
            last_kick_url: default_kick_url(),
            last_you_tube_url: default_yt_url(),
            custom_sites: Vec::new(),
            streamer_mode: false,
            streamer_auto_shield: true,
            streamer_blur_dom: true,
            sport_watchlist: Vec::new(),
            light_theme: false,
            helium_hardening: false,
            zoom_factor: 1.0,
        }
    }
}

pub fn app_dir() -> PathBuf {
    let exe = std::env::current_exe().unwrap_or_else(|_| PathBuf::from("."));
    let dir = exe.parent().unwrap_or_else(|| Path::new(".")).to_path_buf();
    if dir.join("scripts").exists() {
        return dir;
    }
    // Geliştirme sırasında target/release veya target/debug içinden çalışılırsa üst klasörlerde scripts ara
    let mut cur = dir.as_path();
    for _ in 0..4 {
        if let Some(parent) = cur.parent() {
            if parent.join("scripts").exists() {
                return parent.to_path_buf();
            }
            cur = parent;
        } else {
            break;
        }
    }
    dir
}

pub fn load_settings(base: &Path) -> AppSettings {
    let path = base.join("ayarlar.json");
    if let Ok(raw) = fs::read_to_string(&path) {
        let clean = raw.trim_start_matches('\u{feff}');
        if let Ok(cfg) = serde_json::from_str::<AppSettings>(clean) {
            return cfg;
        }
    }
    AppSettings::default()
}

pub fn save_settings(base: &Path, cfg: &AppSettings) {
    let path = base.join("ayarlar.json");
    if let Ok(json) = serde_json::to_string_pretty(cfg) {
        let _ = fs::write(path, json);
    }
}
