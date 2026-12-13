# Velox (`v2.0.0`)

[English](README.md) · [Türkçe](README.tr.md)

> **Lightweight, Atelier-crafted Windows WebView2 browser & 4-in-1 local suite built in pure Rust.**  
> *Zero telemetry, automatic background tab suspension (`TrySuspend`), local Wi-Fi/Android bridge (`Velox Drop`), and native Windows security.*

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-selimoffline%2Fvelox-181717?logo=github)](https://github.com/selimoffline/velox)
[![Build & Release](https://github.com/selimoffline/velox/actions/workflows/release.yml/badge.svg)](https://github.com/selimoffline/velox/actions/workflows/release.yml)

- **Official Website:** [velox-9ml.pages.dev](https://velox-9ml.pages.dev/) · [selimoffline.github.io/velox](https://selimoffline.github.io/velox/)
- **4-in-1 Suite Launcher (`Velox-Suite.exe` · 1.02 MB):** [Download Latest Release](https://github.com/selimoffline/velox/releases/latest/download/Velox-Suite.exe) *(Velox Browser + GigaLoad Pro + Velox Drop Wi-Fi & Android APK + Chromium Extension)*
- **Standalone Browser (`Velox.exe` · 2.26 MB):** [Download Latest Release](https://github.com/selimoffline/velox/releases/latest/download/Velox.exe)
- **All Releases:** [github.com/selimoffline/velox/releases](https://github.com/selimoffline/velox/releases)
- **Maintainer:** [selimoffline](https://github.com/selimoffline)

## Key Features
- **Pure Rust + Microsoft Edge WebView2 (`~2.26 MB`):** No bundled 150 MB browser engine; instant startup and minimal RAM footprint.
- **4-in-1 Velox Suite Ecosystem:** `Velox.exe` + 16-part `GigaLoad Pro` (`127.0.0.1:47890`) + local Wi-Fi `Velox Drop` (`0.0.0.0:47777` / `UDP 47778` + `VeloxDrop.apk`) + [`extensions/velox-assistant`](extensions/velox-assistant) Web Extension.
- **Simple vs. Pro Mode:** Choose between a minimal Rust browser + 3 core addons (**Simple Mode**) or the full studio & command suite (**Pro Mode**) during onboarding or in Settings.
- **7-Step Onboarding & 8-Card Feature Showcase:** Browser data import, theme/accent picker, search engine, ad shield, app bundles, and an interactive feature showcase.
- **Pinned Apps + Standard Tab Bar:** Keep favorite apps like Kick and YouTube pinned while opening search bar queries as closable standard tabs with persistent page zoom.
- **Streamer Shield & Cinema+:** Automatic Windows capture protection (`WDA_EXCLUDEFROMCAPTURE`) on sensitive/auth/mail pages, YouTube Cinema+, Shorts/comment hiding, playback speed lock, `Split` view, `PiP`, and `Audio Only` mode.
- **Atelier Themes & `Ctrl+K` Command Palette:** Light/Dark themes, Material You / Glass / OLED styles, `Ctrl+K` command palette, Glance preview, and Community Showcase.
- **Local BYOK AI Assistant, DeepL & Bitwarden Vault:** Summarize and analyze pages via Gemini, OpenAI, Claude, or Ollama; translate via **DeepL API Free (500k chars/mo BYOK)** or keyless **DeepL Web**; connect **Bitwarden / Vaultwarden** web vault or local `bw serve` (`127.0.0.1:8087`) with zero password storage + CSPRNG password generator.
- **Background Tab Suspension (`TrySuspend`) & 100% Privacy:** Hidden tabs consume 0% CPU. Zero telemetry, zero external servers; all data stays in local `ProfilVerisi/` and `ayarlar.json` ([PRIVACY.md](PRIVACY.md)).

> **Legal Note:** Platform Terms of Service, local network usage of Velox Drop, and optional media processing remain the user's responsibility ([DISCLAIMER.md](DISCLAIMER.md)).

## Quick Migration from Chrome / Edge
Velox **never** attempts to decrypt or crack third-party browser password/cookie databases. Instead, Settings → **Import from Browser** offers 3 safe options:
1. **Single Google Sign-In:** All tabs share one local `ProfilVerisi/` session—sign in once and YouTube, Gmail, Drive, Docs, and Gemini work together.
2. **1-Click Bookmark Import:** Pins your Chrome, Edge, or Brave bookmark bar links directly into Velox tabs.
3. **Cookie File Import (`.json` / `.txt`):** Import exported *Cookie-Editor* (JSON) or Netscape `cookies.txt` files through the official **WebView2 CookieManager**.

## Reproducible Builds & SHA-256 Verification
Official releases are built cleanly from open-source code via [`.github/workflows/release.yml`](.github/workflows/release.yml) with `cargo test` and `cargo clippy` checks:
- **`Velox.exe` (`2,382,059` bytes / `2.27 MB`) SHA-256:** `D732F7E93CBEA602024E283970C6942593A1111FF0A9E3DAF30896EA1FE2B032` ([VirusTotal Report](https://www.virustotal.com/gui/file/d732f7e93cbea602024e283970c6942593a1111ff0a9e3daf30896ea1fe2b032))
- **`Velox-Suite.exe` (`1,068,649` bytes / `1.02 MB`) SHA-256:** `6D1A42A6738AD06F3EFF21E4A1FE0A13DCA03033BB8812CB79BA6499F16BC459`
- **Verify in PowerShell:**
  ```powershell
  Get-FileHash .\Velox.exe -Algorithm SHA256
  Get-FileHash .\Velox-Suite.exe -Algorithm SHA256
  ```

## Build from Source
Requirements: [Rust](https://rustup.rs/) (MSVC or GNU toolchain) and Windows 10/11 (WebView2 Runtime). Optional Android APK requires Android SDK (`android_drop\build_apk.ps1`).

```powershell
# 1. Velox Browser + Unit Tests
cd rust_v2
cargo test
cargo build --release

# 2. 4-in-1 Suite Launcher
cd ..\suite_launcher
cargo test
cargo build --release

# 3. Velox Drop Android APK (Optional)
cd ..\android_drop
.\build_apk.ps1
```

## Contributing & Legal
- Contributing Guide: [CONTRIBUTING.md](CONTRIBUTING.md)
- License: [Apache License 2.0](LICENSE)
- Privacy & KVKK: [PRIVACY.md](PRIVACY.md)
- Disclaimer: [DISCLAIMER.md](DISCLAIMER.md)
- Security Policy: [SECURITY.md](SECURITY.md)
