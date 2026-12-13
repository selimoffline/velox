# Velox (`v2.0.0`)

[English](README.md) · [Türkçe](README.tr.md)

> **Saf Rust çekirdekli, arka plan sekmelerini donduran, Velox Drop Wi-Fi/Android köprülü ve sıfır telemetri toplayan açık kaynaklı Windows masaüstü tarayıcısı.**

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-selimoffline%2Fvelox-181717?logo=github)](https://github.com/selimoffline/velox)
[![Build & Release](https://github.com/selimoffline/velox/actions/workflows/release.yml/badge.svg)](https://github.com/selimoffline/velox/actions/workflows/release.yml)

- **Resmi Web Sitesi:** [velox-9ml.pages.dev](https://velox-9ml.pages.dev/) · [selimoffline.github.io/velox](https://selimoffline.github.io/velox/)
- **Komple 4'ü 1 Arada Paket (`Velox-Suite.exe` · 1.02 MB):** [Son Sürümü İndir](https://github.com/selimoffline/velox/releases/latest/download/Velox-Suite.exe) *(Velox Tarayıcı + GigaLoad Pro + Velox Drop Wi-Fi & Android APK + Chrome/Edge Web Eklentisi tek pakette)*
- **Tekli Tarayıcı (`Velox.exe` · 2.26 MB):** [Son Sürümü İndir](https://github.com/selimoffline/velox/releases/latest/download/Velox.exe)
- **Depo & Sürümler:** [github.com/selimoffline/velox/releases](https://github.com/selimoffline/velox/releases)
- **Geliştirici:** [selimoffline](https://github.com/selimoffline)

## Özellikler
- **Saf Rust + Microsoft Edge WebView2 (`~2.26 MB`):** Gömülü ağır tarayıcı motoru taşımaz; düşük RAM kullanımı ve anında açılış.
- **4'lü Velox Suite Ekosistemi:** `Velox.exe` + 16 parçalı `GigaLoad Pro` (`127.0.0.1:47890`) + yerel Wi-Fi `Velox Drop` (`0.0.0.0:47777` / `UDP 47778` + `VeloxDrop.apk`) + [`extensions/velox-assistant`](extensions/velox-assistant) Web Eklentisi.
- **Basit vs. Gelişmiş Mod:** İlk kurulumda veya ayarlardan tek tıkla yalnızca saf Rust + 3 temel Suite eklentisi (**Basit Mod**) ya da tüm stüdyo ve komuta araçları (**Gelişmiş Mod**).
- **7 Adımlı Açılış & 8'li Özellik Vitrini:** Tarayıcı veri aktarımı, tema/renk seçimi, arama motoru, reklam kalkanı, uygulama paketleri ve 8 maddelik interaktif özellik vitrini.
- **Sabit Siteler + Normal Sekme Çubuğu:** KICK, YouTube gibi favori siteler sabit kalırken arama çubuğundan açılan sayfalar kapatılabilir normal sekmeler olarak açılır; sayfa yakınlaştırma düzeyi sıfırlanmaz, kalıcı korunur.
- **Yayıncı Kalkanı & Sinema+:** Google/mail/şifre alanlarında Windows ekran yakalama koruması (`WDA_EXCLUDEFROMCAPTURE`), YouTube Sinema+, Shorts/yorum gizleme, hız kilidi, `Split` İkiye Bölme, `PiP` Mini Pencere ve `Sadece Ses` modu.
- **Atelier Tema & Çift Mod + `Ctrl+K` Komut Paleti:** Siyah/Beyaz tema geçişi, Material You / Glass / OLED stilleri, Uiverse bileşenleri, `Ctrl+K` komut paleti, Glance önizleme ve Topluluk Vitrini.
- **Yerel BYOK AI Asistanı, DeepL & Bitwarden Kasası:** Gemini, OpenAI, Claude veya Ollama ile sayfa özetleme/analiz; **DeepL API Free (ayda 500.000 karakter ücretsiz BYOK)** veya anahtarsız **DeepL Web** ile çeviri; **Bitwarden / Vaultwarden** web kasası ve yerel `bw serve` (`127.0.0.1:8087`) üzerinden sıfır şifre saklamalı otomatik doldurma + CSPRNG parola üretici.
- **Arka Plan Sekme Dondurma (`TrySuspend`) & %100 Gizlilik:** Gizli sekmeler %0 CPU tüketir. Sıfır telemetri, sıfır sunucu; tüm veriler yalnızca yerel `ProfilVerisi/` ve `ayarlar.json` içinde tutulur ([PRIVACY.md](PRIVACY.md)).

> **Yasal Not:** Platformların Hizmet Şartları (ToS), Velox Drop yerel ağ kullanımı ve ek medya düzenlemeleri kullanıcı sorumluluğundadır ([DISCLAIMER.md](DISCLAIMER.md)).

## Chrome / Edge'den Hızlı Geçiş (Tek Giriş & Veri Aktarma)
Velox, antivirüslerin zararlı yazılım olarak algılayabileceği şifre/veritabanı kırma yöntemlerini **kesinlikle kullanmaz**; bunun yerine Ayarlar → **Tarayıcıdan Aktar** sekmesinde 3 güvenli seçenek sunar:
1. **Tek Google Girişi = Tüm Servisler:** Velox'taki tüm sekmeler aynı yerel `ProfilVerisi/` oturumunu paylaşır. Google'a **bir kez** giriş yaptığınızda YouTube, Gmail, Drive, Docs ve Gemini aynı anda açılır.
2. **1 Tıkla Yer İmleri Aktarma:** Chrome, Edge veya Brave yer imi çubuğunuzdaki bağlantıları tek tıkla Velox sekmelerine sabitler.
3. **Çerez Dosyasından Oturum Taşıma (`.json` / `.txt`):** Diğer tarayıcınızdan *Cookie-Editor* (JSON) veya Netscape `cookies.txt` olarak dışa aktardığınız çerezleri seçtiğinizde resmi **WebView2 CookieManager** üzerinden ortak profile eklenir.

## Doğrulanabilir Güvenlik & SHA-256
Resmî sürümler GitHub Actions [`.github/workflows/release.yml`](.github/workflows/release.yml) üzerinden açık kaynak koddan otomatik derlenir:
- **Güncel `Velox.exe` (`2,384,619` byte / `2.27 MB`) SHA-256:** `09D98FAFC1B274B7E17642EB3172BF3D8A2F6D6C6BB19AB45C0B2DD4672D8827` ([VirusTotal Raporu](https://www.virustotal.com/gui/file/09d98fafc1b274b7e17642eb3172bf3d8a2f6d6c6bb19ab45c0b2dd4672d8827))
- **Güncel `Velox-Suite.exe` (`1,068,649` byte / `1.02 MB`) SHA-256:** `6D1A42A6738AD06F3EFF21E4A1FE0A13DCA03033BB8812CB79BA6499F16BC459`
- **PowerShell Bütünlük Kontrolü:** `Get-FileHash .\Velox.exe -Algorithm SHA256` ve `Get-FileHash .\Velox-Suite.exe -Algorithm SHA256`

## Kaynak Koddan Derleme
Gereksinimler: [Rust](https://rustup.rs/) (MSVC / GNU toolchain) ve Windows 10/11 (WebView2 Runtime). Android APK için Android SDK (`android_drop\build_apk.ps1`).

```powershell
# 1. Velox Tarayıcı & Birim Testleri
cd rust_v2
cargo test
cargo build --release

# 2. 4'ü 1 Arada Suite Başlatıcı
cd ..\suite_launcher
cargo test
cargo build --release

# 3. Velox Drop Android APK (İsteğe bağlı)
cd ..\android_drop
.\build_apk.ps1
```

## Hukuki Bilgiler & Katkı
- Katkı Rehberi: [CONTRIBUTING.md](CONTRIBUTING.md)
- Lisans: [Apache License 2.0](LICENSE)
- Gizlilik & KVKK: [PRIVACY.md](PRIVACY.md)
- Hukuki Uyarı: [DISCLAIMER.md](DISCLAIMER.md)
- Güvenlik: [SECURITY.md](SECURITY.md)
