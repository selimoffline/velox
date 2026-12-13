# Velox (v2.6)

> **Lightweight, Atelier-crafted Windows WebView2 browser & 4-in-1 local suite built with Rust.**  
> *Saf Rust çekirdekli, arka plan sekmelerini donduran, Velox Drop Wi-Fi/Android köprülü ve sıfır telemetri toplayan açık kaynaklı Windows masaüstü tarayıcısı.*

[![License: Apache-2.0](https://img.shields.io/badge/License-Apache--2.0-blue.svg)](LICENSE)
[![GitHub](https://img.shields.io/badge/GitHub-selimoffline%2Fvelox-181717?logo=github)](https://github.com/selimoffline/velox)
[![Build & Release](https://github.com/selimoffline/velox/actions/workflows/release.yml/badge.svg)](https://github.com/selimoffline/velox/actions/workflows/release.yml)

- **Resmi Web Sitesi:** [selimoffline.github.io/velox](https://selimoffline.github.io/velox/)
- **Komple 4'ü 1 Arada Paket (`Velox-Suite.exe` · 2.93 MB):** [Velox-Suite.exe](Velox-Suite.exe) (Velox Tarayıcı + GigaLoad Pro + Velox Drop Wi-Fi & Android APK + Chrome/Edge Web Eklentisi tek pakette)
- **Tekli Tarayıcı (`Velox.exe` · 1.93 MB / 1.979,5 KB):** [Velox.exe](Velox.exe)
- **Depo & Sürümler:** [github.com/selimoffline/velox/releases](https://github.com/selimoffline/velox/releases)
- **Geliştirici:** [selimoffline](https://github.com/selimoffline)

## Özellikler / Features
- **Saf Rust + Microsoft Edge WebView2 (`~1.93 MB`):** Gömülü ağır tarayıcı motoru taşımaz; düşük RAM kullanımı ve anında açılış.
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
3. **Çerez Dosyasından Oturum Taşıma (`.json` / `.txt`):** Diğer tarayıcınızdan *Cookie-Editor* (JSON) veya Netscape `cookies.txt` olarak dışa aktardığınız çerezleri seçtiğinizde resmi **WebView2 CookieManager** üzerinden ortak profile eklenir; sekmeyi yenilemeniz yeterlidir.

## Neden ~1.93 MB? & Doğrulanabilir Güvenlik

1. **Neden ~1.93 MB (`1.979,5 KB`)?**  
   *Electron gibi 150 MB'lık ikinci bir tarayıcı taşımaz; saf Rust + Windows'un yerleşik resmi WebView2 motorunu kullanır.* Bu yüzden dosya boyutu küçüktür ve kaynak kodu %100 açıktır.
2. **GitHub Actions Otomatik Derleme & SHA-256 Doğrulama:**  
   Resmî `Velox.exe` sürümleri geliştirici bilgisayarından değil, doğrudan GitHub'ın kendi `windows-latest` sunucularında [`.github/workflows/release.yml`](.github/workflows/release.yml) üzerinden açık kaynak koddan otomatik derlenir ve `Velox.exe.sha256` doğrulama dosyasıyla yayınlanır.
   - **Güncel `Velox.exe` SHA-256 (`2.04 MB` / `2.089 KB`):** `7BB478E86B655314D2177D74D47D995FCD83C73BBEF8AC1B353586B8004EF810`
   - **Güncel `Velox-Suite.exe` SHA-256 (`3.04 MB` / `3.111 KB`):** `F008111E26B8A7713440A96168A15F0DF11707B99AC520A6801E95D8EF378013`
   - **PowerShell Bütünlük Kontrolü:** `Get-FileHash .\Velox.exe -Algorithm SHA256` ve `Get-FileHash .\Velox-Suite.exe -Algorithm SHA256`
   - **VirusTotal Raporu:** Final sürüm yayınlandığında eklenecektir.
3. **1 Komutla Kendi `.exe`'ni Derle (~10 sn):**  
   İsteyen herkes `cd rust_v2` && `cargo build --release` komutuyla saniyeler içinde kendi `Velox.exe` dosyasını sıfırdan üretebilir.

## Kaynak Koddan Derleme / Build from Source
Gereksinimler: [Rust](https://rustup.rs/) (MSVC / GNU toolchain) ve Windows 10/11 (WebView2 Runtime). Android APK için Android SDK (`android_drop\build_apk.ps1`).

```powershell
# 1. Velox Tarayıcı
cd rust_v2
cargo build --release

# 2. 4'ü 1 Arada Suite Başlatıcı
cd ..\suite_launcher
cargo build --release

# 3. Velox Drop Android APK (İsteğe bağlı)
cd ..\android_drop
.\build_apk.ps1
```

Derlenen dosyalar `rust_v2\target\release\velox.exe` ve `suite_launcher\target\release\velox_suite.exe` olarak oluşur.

## Altyapı, Açık Kaynak Teşekkürleri & İlham
- **Çalışma Zamanı & Çekirdek:** [Microsoft Edge WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/) (Chromium/Blink motoru), **Rust** ve açık kaynak paketler (`windows`, `windows-core`, `webview2-com`, `serde`, `serde_json`).
- **Ekosistem & Köprü:** **Node.js**, **aria2**, **yt-dlp** (GigaLoad Pro `127.0.0.1:47890`), **Android SDK** (`VeloxDrop.apk`) ve **Chromium Manifest V3** eklenti standardı.
- **Tasarım İlhamı & Bağımsızlık:** Arayüz ve UX ergonomi fikirlerinde **Zen Browser, Arc, Google Chrome, Microsoft Edge, Brave, Material Design 3, Linear, Raycast, macOS** yaklaşımları ile **MIT/açık lisanslı Uiverse** CSS bileşen uyarlamalarından ilham alınmıştır. Velox sıfırdan yazılmış bağımsız bir Apache-2.0 projesidir; adı geçen hiçbir markanın kaynak kodu veya tescilli logosu kopyalanmamıştır ve resmi bağ/onay bulunmamaktadır.

## Hukuki Bilgiler & Gizlilik / Legal & Privacy
- Lisans: [Apache License 2.0](LICENSE)
- Gizlilik & KVKK: [PRIVACY.md](PRIVACY.md)
- Hukuki Uyarı & Sorumluluk Reddi: [DISCLAIMER.md](DISCLAIMER.md)
- Güvenlik: [SECURITY.md](SECURITY.md)
