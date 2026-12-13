/// Security, URL validation, input sanitization, and encoding helpers for Velox.

pub fn is_blocked_scheme(raw: &str) -> bool {
    let lower = raw.trim().to_ascii_lowercase();
    let blocked = [
        "javascript:",
        "file:",
        "data:",
        "vbscript:",
        "edge:",
        "about:",
        "blob:",
    ];
    if blocked.iter().any(|s| lower.starts_with(s)) {
        return true;
    }
    if lower.contains("://") && !lower.starts_with("http://") && !lower.starts_with("https://") {
        return true;
    }
    false
}

pub fn sanitize_http_url(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|c| !c.is_control())
        .collect();
    if cleaned.is_empty() || is_blocked_scheme(&cleaned) {
        return None;
    }
    let lower = cleaned.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        Some(cleaned)
    } else if cleaned.contains('.') && !cleaned.contains(' ') {
        Some(format!("https://{cleaned}"))
    } else {
        None
    }
}

pub fn sanitize_quality(raw: &str) -> &'static str {
    match raw.trim() {
        "max" => "max",
        "hd2160" => "hd2160",
        "hd1440" => "hd1440",
        "hd1080" => "hd1080",
        "hd720" => "hd720",
        "auto" => "auto",
        "2160p" => "2160p",
        "1440p" => "1440p",
        "1080p" => "1080p",
        "720p" => "720p",
        "480p" => "480p",
        "360p" => "360p",
        _ => "max",
    }
}

pub fn sanitize_color(raw: &str) -> String {
    let t = raw.trim();
    if let Some(hex) = t.strip_prefix('#') {
        if (hex.len() == 3 || hex.len() == 6) && hex.chars().all(|c| c.is_ascii_hexdigit()) {
            return format!("#{hex}");
        }
    }
    "#0a84ff".to_string()
}

pub fn sanitize_font(raw: &str) -> &'static str {
    match raw.trim() {
        "system" => "system",
        "segoe" => "segoe",
        "mono" => "mono",
        "serif" => "serif",
        "rounded" => "rounded",
        _ => "system",
    }
}

pub fn sanitize_rate(raw: &str) -> &'static str {
    match raw.trim() {
        "1.0" => "1.0",
        "1.25" => "1.25",
        "1.5" => "1.5",
        "1.75" => "1.75",
        "2.0" => "2.0",
        _ => "1.0",
    }
}

pub fn sanitize_ui_style(raw: &str) -> &'static str {
    match raw.trim() {
        "macos" => "macos",
        "android" => "android",
        "fluent" => "fluent",
        "oled" => "oled",
        _ => "macos",
    }
}

pub fn sanitize_ui_radius(raw: &str) -> &'static str {
    match raw.trim() {
        "sharp" => "sharp",
        "standard" => "standard",
        "pill" => "pill",
        _ => "standard",
    }
}

pub fn sanitize_ui_density(raw: &str) -> &'static str {
    match raw.trim() {
        "compact" => "compact",
        "normal" => "normal",
        "touch" => "touch",
        _ => "normal",
    }
}

pub fn is_sensitive_url(url: &str) -> bool {
    let lower = url.trim().to_ascii_lowercase();
    if lower.is_empty() {
        return false;
    }
    const SENSITIVE_PATTERNS: &[&str] = &[
        "accounts.google.",
        "mail.google.",
        "myaccount.google.",
        "drive.google.",
        "contacts.google.",
        "messages.google.",
        "outlook.live.",
        "outlook.office",
        "mail.yahoo.",
        "proton.me",
        "mail.proton",
        "web.whatsapp.com",
        "web.telegram.org",
        "discord.com/channels/@me",
        "turkiye.gov.tr",
        "giris.turkiye.gov.tr",
        "garantibbva",
        "isbank.com.tr",
        "akbank.com",
        "yapikredi.com.tr",
        "ziraatbank.com.tr",
        "enpara.com",
        "papara.com",
        "paypal.com",
        "stripe.com/dashboard",
        "/login",
        "/signin",
        "/sign-in",
        "/auth",
        "/oauth",
        "/sso",
        "/password",
        "/sifre",
        "/2fa",
        "/mfa",
        "/checkout",
        "login.",
        "signin.",
        "auth.",
    ];
    SENSITIVE_PATTERNS.iter().any(|p| lower.contains(p))
}

pub fn url_encode_query(raw: &str) -> String {
    let mut out = String::with_capacity(raw.len() * 2);
    for b in raw.trim().bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            c if !c.is_ascii_control() => {
                out.push_str(&format!("%{:02X}", c));
            }
            _ => {}
        }
    }
    out
}

#[allow(dead_code)]
pub fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(((input.len() + 2) / 3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = if chunk.len() > 1 { chunk[1] as u32 } else { 0 };
        let b2 = if chunk.len() > 2 { chunk[2] as u32 } else { 0 };
        let triple = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((triple >> 18) & 0x3f) as usize] as char);
        out.push(TABLE[((triple >> 12) & 0x3f) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((triple >> 6) & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(triple & 0x3f) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_dangerous_schemes() {
        assert!(is_blocked_scheme("javascript:alert(1)"));
        assert!(is_blocked_scheme("file:///C:/Windows/win.ini"));
        assert!(is_blocked_scheme("data:text/html,<script>"));
        assert!(is_blocked_scheme("ftp://example.com"));
        assert!(!is_blocked_scheme("https://velox-9ml.pages.dev"));
    }

    #[test]
    fn sanitizes_http_urls() {
        assert_eq!(
            sanitize_http_url("youtube.com"),
            Some("https://youtube.com".to_string())
        );
        assert_eq!(
            sanitize_http_url("https://kick.com/test\n"),
            Some("https://kick.com/test".to_string())
        );
        assert_eq!(sanitize_http_url("javascript:alert(1)"), None);
        assert_eq!(sanitize_http_url("not a domain"), None);
    }

    #[test]
    fn detects_sensitive_urls_for_streamer_shield() {
        assert!(is_sensitive_url("https://accounts.google.com/v3/signin"));
        assert!(is_sensitive_url("https://mail.google.com/mail/u/0/"));
        assert!(is_sensitive_url("https://example.com/login"));
        assert!(!is_sensitive_url("https://www.youtube.com/watch?v=123"));
    }

    #[test]
    fn sanitizes_colors_and_encodes() {
        assert_eq!(sanitize_color("#10b981"), "#10b981");
        assert_eq!(sanitize_color("red"), "#0a84ff");
        assert_eq!(url_encode_query("hello world!"), "hello%20world%21");
        assert_eq!(encode_base64(b"velox"), "dmVsb3g=");
    }
}
