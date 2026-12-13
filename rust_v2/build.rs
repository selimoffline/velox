use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=app.rc");
    println!("cargo:rerun-if-changed=app.manifest");
    println!("cargo:rerun-if-changed=../app.ico");

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());

    // Assemble modular UI parts into OUT_DIR/ui.html
    let ui_parts = [
        "src/ui/01_head.html",
        "src/ui/02_styles.html",
        "src/ui/03_body.html",
        "src/ui/04_core_scripts.html",
        "src/ui/05_feature_scripts.html",
    ];
    let mut assembled = String::new();
    for part in ui_parts {
        println!("cargo:rerun-if-changed={part}");
        let content = fs::read_to_string(part).unwrap_or_else(|e| panic!("Failed to read {part}: {e}"));
        assembled.push_str(&content);
    }
    fs::write(out_dir.join("ui.html"), assembled).expect("Failed to write assembled ui.html");

    if !Path::new("../app.ico").exists() {
        return;
    }

    let obj_path = out_dir.join("app_res.o");
    let status = Command::new("windres")
        .args(["app.rc", "-O", "coff", "-o"])
        .arg(&obj_path)
        .status()
        .expect("windres failed");
    assert!(status.success(), "windres failed");

    println!("cargo:rustc-link-arg={}", obj_path.display());
}
