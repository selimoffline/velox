#![windows_subsystem = "windows"]

use std::fs;
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::Command;
use std::time::Duration;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

const VELOX_EXE: &[u8] = include_bytes!("../../Velox.exe");
const WEBVIEW2_LOADER_DLL: &[u8] = include_bytes!("../../WebView2Loader.dll");

const GIGA_SERVER_JS: &[u8] = include_bytes!("../../suite/gigaload/server.js");
const GIGA_PRO_EXE: &[u8] = include_bytes!("../../suite/gigaload/GigaLoad_Pro.exe");
const GIGA_ICO: &[u8] = include_bytes!("../../suite/gigaload/gigaload.ico");
const GIGA_BAT: &[u8] = include_bytes!("../../suite/gigaload/GigaLoad_Baslat.bat");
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
const DROP_BAT: &[u8] = include_bytes!("../../suite/veloxdrop/VeloxDrop_Baslat.bat");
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

fn is_gigaload_listening() -> bool {
    let addr: SocketAddr = "127.0.0.1:47890".parse().unwrap();
    TcpStream::connect_timeout(&addr, Duration::from_millis(250)).is_ok()
}

fn is_veloxdrop_listening() -> bool {
    let addr: SocketAddr = "127.0.0.1:47777".parse().unwrap();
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
    write_asset(&velox_target, VELOX_EXE);
    write_asset(&suite_dir.join("WebView2Loader.dll"), WEBVIEW2_LOADER_DLL);

    write_asset(&giga_dir.join("server.js"), GIGA_SERVER_JS);
    write_asset(&giga_dir.join("GigaLoad_Pro.exe"), GIGA_PRO_EXE);
    write_asset(&giga_dir.join("gigaload.ico"), GIGA_ICO);
    write_asset(&giga_dir.join("GigaLoad_Baslat.bat"), GIGA_BAT);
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
    write_asset(&drop_dir.join("VeloxDrop_Baslat.bat"), DROP_BAT);
    write_asset(&drop_pub.join("index.html"), DROP_PUB_HTML);
    write_asset(&drop_pub.join("veloxdrop-logo.png"), DROP_PUB_LOGO);
    write_asset(&drop_pub.join("VeloxDrop.apk"), DROP_PUB_APK);

    if !is_gigaload_listening() {
        let _ = Command::new("node")
            .arg("server.js")
            .current_dir(&giga_dir)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    if !is_veloxdrop_listening() {
        let _ = Command::new("node")
            .arg("server.js")
            .current_dir(&drop_dir)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }

    let _ = Command::new(&velox_target)
        .current_dir(&suite_dir)
        .spawn();
}
