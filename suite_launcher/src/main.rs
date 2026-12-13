#![windows_subsystem = "windows"]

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
const DROP_PUB_APK: &[u8] = include_bytes!("../../suite/veloxdrop/public/VeloxDrop.apk");

fn write_asset(path: &Path, bytes: &[u8]) {
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if let Ok(mut f) = fs::File::create(path) {
        let _ = f.write_all(bytes);
    }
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
        let status = Command::new("curl.exe")
            .args(["-fsSL", "--retry", "2", "-o"])
            .arg(&tmp)
            .arg(url)
            .creation_flags(CREATE_NO_WINDOW)
            .status();
        if matches!(status, Ok(s) if s.success())
            && fs::metadata(&tmp).map(|m| m.len() > 100_000).unwrap_or(false)
            && fs::rename(&tmp, target).is_ok()
        {
            return true;
        }
        let _ = fs::remove_file(&tmp);
    }
    false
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
    write_asset(&drop_pub.join("VeloxDrop.apk"), DROP_PUB_APK);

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
        assert!(!DROP_PUB_APK.is_empty());
    }
}
