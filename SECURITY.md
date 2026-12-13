# Güvenlik Politikası (Security Policy)

## Uygulanan Teknik Güvenlik Önlemleri
- **Sıfır Telemetri & Sıfır Sunucu:** Velox hiçbir uzak sunucuya bağlanmaz; tüm oturum ve tercihler yalnızca kullanıcının cihazında yerel olarak kalır.
- **WebView2 Host-Object İzolasyonu:** Tüm WebView2 pencerelerinde `SetAreHostObjectsAllowed(false)` uygulanarak web içeriklerinin yerel COM/host nesnelerine erişimi engellenir.
- **Sıkı URL Şema Beyaz Listesi:** Gezinme, özel site ekleme ve harici oynatıcı çağrılarında yalnızca `http://` ve `https://` şemalarına izin verilir; `javascript:`, `file:`, `data:`, `vbscript:`, `edge:`, `about:` ve `blob:` şemaları engellenir.
- **Parametre & Argüman Enjeksiyonu Koruması:** Kalite ve renk parametreleri sunucu tarafı (Rust) beyaz listelerinden geçirilir; harici medya oynatıcı çağrılarında `--` argüman ayırıcısı ve kontrol karakteri temizliği uygulanır.
- **Velox Drop Yerel Ağ Güvenliği:** `0.0.0.0:47777` (HTTP) ve `UDP 47778` (cihaz keşfi) portları yalnızca kullanıcı Velox Drop'u başlattığında yerel Wi-Fi (LAN) ağı için açılır; halka açık/güvensiz ağlarda kapalı tutulmalıdır.
- **Açık Kaynak Denetlenebilirlik:** Kaynak kodu tamamen açıktır; herkes derlenebilir kodu bağımsız olarak inceleyebilir.

## Güvenlik Açığı ve Yasal Bildirimler
- **Güvenlik Açığı Bildirimi:** Velox kaynak kodunda bir güvenlik açığı tespit ederseniz, lütfen herkese açık Issue açmak yerine GitHub Security Advisories (Private Vulnerability Reporting) üzerinden veya proje deposunun resmi iletişim kanallarından bildirin.
- **Resmi Makam / Hukuki Bildirim Kanalı:** Yetkili adli/idari makamlar ve mevzuat bildirimleri için proje deposunun resmi iletişim kanalı ve GitHub Issues/Advisories kanalları üzerinden doğrudan bildirim yapılabilir.

## Bütünlük Doğrulaması (SHA-256)
Resmi GitHub Releases ve depo üzerinden indirilen `Velox.exe`, `Velox-Suite.exe` ve `VeloxDrop.apk` dosyaları için SHA-256 doğrulama özetleri paylaşılır:

```powershell
Get-FileHash .\Velox.exe -Algorithm SHA256
Get-FileHash .\Velox-Suite.exe -Algorithm SHA256
```
