use std::path::{Path, PathBuf};
use std::process::{Child, Command};

pub struct MpvRunner {
    child: Option<Child>,
}

impl MpvRunner {
    pub fn new() -> Self {
        Self { child: None }
    }

    pub fn stop(&mut self) {
        if let Some(mut c) = self.child.take() {
            let _ = c.kill();
            let _ = c.wait();
        }
    }

    pub fn launch(&mut self, app_dir: &Path, stream_url: &str, title: &str) -> Result<(), String> {
        let clean_url: String = stream_url.trim().chars().filter(|c| !c.is_control()).collect();
        let lower_url = clean_url.to_ascii_lowercase();
        if !lower_url.starts_with("http://") && !lower_url.starts_with("https://") {
            return Err("Gecersiz akis URL'si".to_string());
        }
        let clean_title: String = title
            .chars()
            .filter(|c| !c.is_control())
            .take(120)
            .collect();

        self.stop();
        let mpv_path = find_mpv_exe(app_dir).ok_or_else(|| "mpv.exe bulunamadi".to_string())?;
        let input_conf = app_dir.join("scripts").join("mpv-live-input.conf");

        let mut cmd = Command::new(&mpv_path);
        cmd.arg("--force-window=immediate")
            .arg("--profile=low-latency")
            .arg("--hwdec=auto-safe")
            .arg(format!("--title={}", clean_title));

        if input_conf.exists() {
            cmd.arg(format!("--input-conf={}", input_conf.display()));
        }
        cmd.arg("--").arg(&clean_url);

        let child = cmd.spawn().map_err(|e| format!("mpv baslatilamadi: {e}"))?;
        self.child = Some(child);
        Ok(())
    }
}

fn find_mpv_exe(app_dir: &Path) -> Option<PathBuf> {
    let candidates = [
        app_dir.join("mpv").join("mpv.exe"),
        app_dir.join("mpv.exe"),
        PathBuf::from(r"C:\Program Files\mpv\mpv.exe"),
        PathBuf::from(r"C:\mpv\mpv.exe"),
    ];
    for c in candidates {
        if c.exists() {
            return Some(c);
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for p in path_var.split(';') {
            let candidate = Path::new(p).join("mpv.exe");
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}
