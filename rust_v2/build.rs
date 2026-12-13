use std::env;
use std::path::{Path, PathBuf};
use std::process::Command;

fn main() {
    println!("cargo:rerun-if-changed=app.rc");
    println!("cargo:rerun-if-changed=app.manifest");
    println!("cargo:rerun-if-changed=../app.ico");

    if !Path::new("../app.ico").exists() {
        return;
    }

    let out_dir = PathBuf::from(env::var("OUT_DIR").unwrap());
    let obj_path = out_dir.join("app_res.o");

    let status = Command::new("windres")
        .args(["app.rc", "-O", "coff", "-o"])
        .arg(&obj_path)
        .status()
        .expect("windres failed");
    assert!(status.success(), "windres failed");

    println!("cargo:rustc-link-arg={}", obj_path.display());
}
