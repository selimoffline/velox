#![windows_subsystem = "windows"]

#[path = "../../rust_v2/src/http_client.rs"]
mod http_client;

use std::fs;
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const VELOX_CDN_URL: &str = "https://velox-9ml.pages.dev/downloads/Velox.exe";
const VELOX_GH_URL: &str = "https://github.com/selimoffline/velox/releases/latest/download/Velox.exe";
const APK_GH_URL: &str = "https://github.com/selimoffline/velox/releases/latest/download/VeloxDrop.apk";

const GIGA_SERVER_JS: &[u8] = include_bytes!("../../suite/gigaload/server.js");
const GIGA_ICO: &[u8] = include_bytes!("../../suite/gigaload/gigaload.ico");
const GIGA_PUB_HTML: &[u8] = include_bytes!("../../suite/gigaload/public/index.html");
const GIGA_PUB_CSS: &[u8] = include_bytes!("../../suite/gigaload/public/styles.css");
const GIGA_PUB_OBS_CSS: &[u8] = include_bytes!("../../suite/gigaload/public/velox-obsidian.css");
const GIGA_PUB_JS: &[u8] = include_bytes!("../../suite/gigaload/public/app.js");
const GIGA_PUB_LOGO: &[u8] = include_bytes!("../../suite/gigaload/public/gigaload-logo.png");

const EXT_MANIFEST: &[u8] = include_bytes!("../../extensions/velox-assistant/manifest.json");
const EXT_POPUP_HTML: &[u8] = include_bytes!("../../extensions/velox-assistant/popup.html");
const EXT_POPUP_JS: &[u8] = include_bytes!("../../extensions/velox-assistant/popup.js");
const EXT_ICON_16: &[u8] = include_bytes!("../../extensions/velox-assistant/icons/icon16.png");
const EXT_ICON_48: &[u8] = include_bytes!("../../extensions/velox-assistant/icons/icon48.png");
const EXT_ICON_128: &[u8] = include_bytes!("../../extensions/velox-assistant/icons/icon128.png");

const DROP_SERVER_JS: &[u8] = include_bytes!("../../suite/veloxdrop/server.js");
const DROP_ICO: &[u8] = include_bytes!("../../suite/veloxdrop/veloxdrop.ico");
const DROP_PUB_HTML: &[u8] = include_bytes!("../../suite/veloxdrop/public/index.html");
const DROP_PUB_LOGO: &[u8] = include_bytes!("../../suite/veloxdrop/public/veloxdrop-logo.png");

fn write_asset(path: &Path, bytes: &[u8]) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(mut f) = fs::File::create(path) {
        let _ = f.write_all(bytes);
    }
}

fn download_via_winhttp(url: &str, tmp: &Path, target: &Path, min_bytes: u64) -> bool {
    if let Ok((200, bytes)) = http_client::http_request("GET", url, "", None, 30_000) {
        if (bytes.len() as u64) > min_bytes && fs::write(tmp, &bytes).is_ok() {
            if fs::rename(tmp, target).is_ok() {
                return true;
            }
        }
    }
    let _ = fs::remove_file(tmp);
    false
}

fn ensure_velox_binary(exe_dir: &Path, suite_dir: &Path, target: &Path) -> bool {
    if target.is_file() && fs::metadata(target).map(|m| m.len() > 100_000).unwrap_or(false) {
        return true;
    }
    let _ = fs::create_dir_all(suite_dir);
    let sibling = exe_dir.join("Velox.exe");
    if sibling.is_file() && fs::metadata(&sibling).map(|m| m.len() > 100_000).unwrap_or(false) {
        if fs::copy(&sibling, target).is_ok() {
            return true;
        }
    }
    for url in [VELOX_CDN_URL, VELOX_GH_URL] {
        let tmp = suite_dir.join("Velox.exe.tmp");
        if download_via_winhttp(url, &tmp, target, 100_000) {
            return true;
        }
    }
    false
}

fn ensure_veloxdrop_apk(exe_dir: &Path, drop_pub: &Path) {
    let target = drop_pub.join("VeloxDrop.apk");
    if target.is_file() && fs::metadata(&target).map(|m| m.len() > 10_000).unwrap_or(false) {
        return;
    }
    let candidates = [
        exe_dir.join("VeloxDrop.apk"),
        exe_dir.join("suite").join("veloxdrop").join("public").join("VeloxDrop.apk"),
    ];
    for src in candidates {
        if src.is_file() && fs::copy(&src, &target).is_ok() {
            return;
        }
    }
    let tmp = drop_pub.join("VeloxDrop.apk.tmp");
    let _ = download_via_winhttp(APK_GH_URL, &tmp, &target, 10_000);
}

fn is_port_listening(port: u16) -> bool {
    let addr: SocketAddr = ([127, 0, 0, 1], port).into();
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

fn main() {
    let exe_dir = std::env::current_exe()
        .ok()
        .and_then(|p| p.parent().map(|d| d.to_path_buf()))
        .unwrap_or_else(|| std::env::current_dir().unwrap());

    let suite_dir = exe_dir.join("VeloxSuite");
    let giga_dir = suite_dir.join("gigaload");
    let giga_pub = giga_dir.join("public");
    let drop_dir = suite_dir.join("veloxdrop");
    let drop_pub = drop_dir.join("public");
    let ext_dir = suite_dir.join("extensions").join("velox-assistant");

    let velox_target = suite_dir.join("Velox.exe");

    write_asset(&giga_dir.join("server.js"), GIGA_SERVER_JS);
    write_asset(&giga_dir.join("gigaload.ico"), GIGA_ICO);
    write_asset(&giga_pub.join("index.html"), GIGA_PUB_HTML);
    write_asset(&giga_pub.join("styles.css"), GIGA_PUB_CSS);
    write_asset(&giga_pub.join("velox-obsidian.css"), GIGA_PUB_OBS_CSS);
    write_asset(&giga_pub.join("app.js"), GIGA_PUB_JS);
    write_asset(&giga_pub.join("gigaload-logo.png"), GIGA_PUB_LOGO);

    write_asset(&ext_dir.join("manifest.json"), EXT_MANIFEST);
    write_asset(&ext_dir.join("popup.html"), EXT_POPUP_HTML);
    write_asset(&ext_dir.join("popup.js"), EXT_POPUP_JS);
    write_asset(&ext_dir.join("icons").join("icon16.png"), EXT_ICON_16);
    write_asset(&ext_dir.join("icons").join("icon48.png"), EXT_ICON_48);
    write_asset(&ext_dir.join("icons").join("icon128.png"), EXT_ICON_128);

    write_asset(&drop_dir.join("server.js"), DROP_SERVER_JS);
    write_asset(&drop_dir.join("veloxdrop.ico"), DROP_ICO);
    write_asset(&drop_pub.join("index.html"), DROP_PUB_HTML);
    write_asset(&drop_pub.join("veloxdrop-logo.png"), DROP_PUB_LOGO);
    ensure_veloxdrop_apk(&exe_dir, &drop_pub);

    if !is_port_listening(47890) {
        let _ = Command::new("node")
            .arg("server.js")
            .current_dir(&giga_dir)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    if !is_port_listening(47777) {
        let _ = Command::new("node")
            .arg("server.js")
            .current_dir(&drop_dir)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    if ensure_velox_binary(&exe_dir, &suite_dir, &velox_target) {
        let _ = Command::new(&velox_target)
            .current_dir(&suite_dir)
            .spawn();
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn embedded_suite_assets_are_non_empty() {
        assert!(!GIGA_SERVER_JS.is_empty());
        assert!(!DROP_SERVER_JS.is_empty());
        assert!(!EXT_MANIFEST.is_empty());
        assert!(!DROP_PUB_HTML.is_empty());
    }
}
