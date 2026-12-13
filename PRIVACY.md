# Gizlilik Politikası & KVKK Aydınlatma Metni (Privacy Policy)

## Türkçe (6698 Sayılı KVKK Kapsamında Aydınlatma Metni)

**Velox** ve **4'lü Velox Suite** (`Velox.exe`, `GigaLoad Pro`, `Velox Drop` + `VeloxDrop.apk` ve `Chrome/Edge Web Eklentisi`), tamamen kullanıcının kendi cihazında yerel olarak çalışan, açık kaynaklı bir masaüstü tarayıcı ekosistemidir.

1. **Veri Sorumlusu Statüsü (6698 Sayılı KVKK m. 3/1-ı):**
   - Velox hiçbir kişisel veriyi toplamaz, işlemez, aktarmaz ve herhangi bir uzak sunucuya iletmez; geliştiriciye bağlı bir backend/log sunucusu bulunmamaktadır.
   - Bu teknik mimari gereği geliştirici, kullanıcıların tarama verileri üzerinde veri işleme faaliyeti yürüten bir veri sorumlusu değildir; cihazınızda oluşan tüm yerel verilerin kontrolü münhasıran size aittir.

2. **Sıfır Veri Toplama, Sıfır Telemetri & Sıfır Bilgi (Zero-Knowledge) Mimarisi:**
   - Velox; adınız, e-posta adresiniz, IP adresiniz, tarama geçmişiniz, girdiğiniz siteler, oturum çerezleriniz, hata raporlarınız veya kullanım istatistikleriniz dahil hiçbir kişisel veriyi toplamaz, analiz etmez ve paylaşmaz.
   - Geliştiricinin hiçbir kullanıcının girdiği siteleri, izlediği yayınları veya içerikleri teknik olarak görmesi mümkün değildir.

3. **Yerel Depolama (`ProfilVerisi/` & `ayarlar.json`) ve 4'lü Velox Suite Kapsamı:**
   - Ziyaret ettiğiniz web sitelerine ait çerezler, önbellek ve oturum verileri yalnızca kendi bilgisayarınızdaki `ProfilVerisi/` klasöründe (Microsoft Edge WebView2 profili olarak) saklanır.
   - Uygulama tercihleriniz (pencere konumu, sabit siteler + normal sekmeler, kalıcı sayfa yakınlaştırma düzeyi, Basit/Gelişmiş Mod seçimi, Atelier tema ve kalite seçimi) yalnızca yerel `ayarlar.json` dosyasında tutulur.
   - 4'lü Velox Suite bileşenlerinin tamamı (`Velox.exe`, `GigaLoad Pro`, `Velox Drop` ve `Chrome/Edge Web Eklentisi`) %100 yerel çalışır; dış sunucu bağlantısı veya telemetri içermez.

4. **Velox Drop & Android APK (`VeloxDrop.apk`) Yerel Ağ Gizliliği:**
   - Velox Drop dosya ve pano paylaşım sunucusu yalnızca kullanıcının kendi isteğiyle başlatıldığında yerel ağ üzerinde HTTP (`0.0.0.0:47777`) ve yerel cihaz keşfi için UDP (`47778`) portlarını açar.
   - `VeloxDrop.apk` aynı yerel Wi-Fi (LAN) ağındaki bilgisayarı otomatik keşfederek doğrudan cihazdan cihaza aktarım yapar. Aktarılan dosyalar, bağlantılar veya pano metinleri internet üzerinden ya da geliştirici sunucularından kesinlikle geçmez.

5. **Yayıncı Kalkanı (`WDA_EXCLUDEFROMCAPTURE`) & Ekran Araçları:**
   - Yayıncı Modu etkinleştirildiğinde Windows'un yerleşik pencere koruma bayrağı (`WDA_EXCLUDEFROMCAPTURE`) yerel olarak uygulanır; yayın/kayıt yazılımlarına karşı hassas alanlar gizlenir.
   - Quick Snap ekran yakalama, hassas bilgi sansürü, yerel ses mikseri (%200) ve okuma modu tamamen cihaz içi çalışır; hiçbir ekran görüntüsü veya form verisi toplanmaz.

6. **BYOK Yapay Zeka (AI Asistan), DeepL API & Bitwarden Kasası Gizliliği:**
   - Girdiğiniz API anahtarları (Google Gemini, OpenAI, Anthropic Claude, DeepL API Free/Pro veya yerel Ollama) yalnızca tarayıcının yerel `localStorage` kasasında saklanır ve geliştirici sunucularına kesinlikle iletilmez.
   - AI Asistan veya DeepL Çeviri kullanıldığında istekler doğrudan kendi cihazınızdan seçtiğiniz sağlayıcının resmi API uç noktasına (`api-free.deepl.com` / `api.deepl.com` vb.) gider; Velox hiçbir istemi (prompt), çeviri metnini veya anahtarı aracılık etmez, görmez veya kaydetmez. Anahtarsız kullanımda ise resmi `deepl.com/translator` sayfası doğrudan sekmede açılır.
   - **Bitwarden / Vaultwarden Entegrasyonu:** Velox hiçbir ana parola veya kasa verisi saklamaz/loglamaz. Resmi web kasası (`vault.bitwarden.com` / `vault.bitwarden.eu` / kendi Vaultwarden sunucunuz) doğrudan sekmede açılır; yerel `bw serve` köprüsü yalnızca kendi bilgisayarınızdaki `127.0.0.1` loopback adresi üzerinden çalışır.

7. **Tarayıcıdan Aktar (Yer İmleri & Çerez Dosyası):**
   - Velox; Chrome, Edge veya Brave'in şifrelenmiş sistem parola/çerez veritabanlarını kırmaz veya okumaz.
   - **Yer İmleri Aktarımı** yalnızca standart okunabilir `Bookmarks` JSON dosyasından adresleri yerel ayarlarınıza ekler. **Çerez Dosyası Aktarımı** ise yalnızca sizin kendi elinizle seçtiğiniz `.json`/`.txt` dosyasını resmi Microsoft Edge WebView2 `CookieManager` API'si üzerinden kendi yerel `ProfilVerisi/` oturumunuza işler.

8. **Topluluk Vitrini, Uiverse Bileşenleri & Resmi Web Sitesi Çerez Politikası:**
   - Uygulama içi ve tanıtım sitesindeki Topluluk Vitrini, tema seçimleri ve kullanıcı arayüzü tercihleri yalnızca kendi tarayıcınızın yerel `localStorage` alanında tutulur; merkezi bir veritabanına gönderilmez.
   - Resmi tanıtım sitesi (`selimoffline.github.io/velox`) statik bir GitHub Pages sayfasıdır; sıfır izleme çerezi, sıfır analitik betiği ve sıfır reklam pikseli kullanır.

9. **Üçüncü Taraf Web Siteleri & Silme / İmha Hakkı:**
   - Velox içinde açtığınız tüm harici web siteleri (YouTube, Kick, GitHub, AI araçları vb.) ilgili hizmet sağlayıcıların kendi gizlilik ve çerez politikalarına tabidir.
   - Tüm yerel verilerinizi istediğiniz an `ProfilVerisi/`, `ayarlar.json` dosyasını ve tarayıcı `localStorage` alanını silerek cihazınızdan kalıcı olarak kaldırabilirsiniz.

10. **Resmi Makam & Adli Talep Politikası (5651 / KVKK Uyumluluğu):**
    - Türkiye Cumhuriyeti yetkili adli ve idari makamlarından (mahkemeler, savcılıklar, BTK vb.) veya geçerli hukuki yetkiye sahip resmi mercilerden usulüne uygun resmi bir karar veya talep gelmesi halinde yürürlükteki mevzuata eksiksiz uyum sağlanır.
    - Yazılım %100 yerel çalıştığı ve geliştirici sunucularında hiçbir kullanıcı içeriği, IP veya tarama kaydı tutulmadığı için, böyle bir resmi talepte yetkili makama sunulabilecek bilgi *"geliştirici tarafında hiçbir kullanıcı verisinin veya log kaydının bulunmadığına dair resmi teknik beyan"* ile sınırlıdır.
    - Resmi makam kararıyla talep edilen katalog/URL kaldırma veya mevzuata yönelik yazılım güncellemeleri derhal uygulanır.

---

## English (GDPR & Privacy Summary)

**Velox** and the **4-in-1 Velox Suite** (`Velox.exe`, `GigaLoad Pro`, `Velox Drop` + `VeloxDrop.apk`, and `Chrome/Edge Web Extension`) form a 100% local, open-source Windows desktop browser ecosystem built on Microsoft Edge WebView2.

- **Zero Telemetry & Zero-Knowledge Architecture:** Velox has no backend server and collects, stores, or transmits **no** personal data, analytics, crash reports, IP addresses, or browsing history. The developer cannot technically see any user's visited sites, cookies, or content.
- **Data Controller Status (GDPR Art. 4(7)):** All browsing state (`ProfilVerisi/`), preferences (`ayarlar.json` — pinned sites, persistent zoom, Simple/Advanced mode, Atelier theme), and BYOK AI keys (`localStorage`) remain exclusively on your local machine under your sole control.
- **Velox Drop & Android APK (`0.0.0.0:47777` / `UDP 47778`):** Operates strictly over your local Wi-Fi (LAN) when started by you. Files and clipboard items travel directly between your devices and never pass through external or developer servers.
- **Streamer Shield (`WDA_EXCLUDEFROMCAPTURE`) & Local Tools:** Applies Windows' native capture-exclusion flag locally; screen capture, blur, audio mixer, and community showcase entries (`localStorage`) never leave your device.
- **BYOK AI & Browser Import:** API requests go directly from your device to your chosen AI provider; Velox never proxies or logs prompts or keys. Browser import reads only standard unencrypted `Bookmarks` JSON and user-selected `.json`/`.txt` cookie files via the official WebView2 `CookieManager` API—never decrypting browser credential databases.
- **Static Docs Site:** `selimoffline.github.io/velox` uses zero tracking cookies, zero analytics, and zero ad pixels.
- **Lawful Government & Court Requests:** Velox complies fully with valid court orders and official requests from competent legal/administrative authorities, providing a formal technical attestation that zero user records are held and promptly executing any legally mandated catalog/URL or compliance updates.
