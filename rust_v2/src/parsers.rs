/// Pure parsers for browser bookmarks (JSON) and cookie exports (JSON / Netscape).

use crate::security::sanitize_http_url;

pub struct ImportedCookie {
    pub name: String,
    pub value: String,
    pub domain: String,
    pub path: String,
    pub secure: bool,
    pub http_only: bool,
    pub expires: Option<f64>,
}

pub fn collect_bookmarks_from_json(
    val: &serde_json::Value,
    out: &mut Vec<(String, String)>,
    limit: usize,
) {
    if out.len() >= limit {
        return;
    }
    if let Some(obj) = val.as_object() {
        let typ = obj.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if typ == "url" {
            let name = obj.get("name").and_then(|v| v.as_str()).unwrap_or("").trim();
            let url = obj.get("url").and_then(|v| v.as_str()).unwrap_or("").trim();
            if let Some(clean_url) = sanitize_http_url(url) {
                let label = if name.is_empty() {
                    clean_url.chars().take(24).collect::<String>()
                } else {
                    name.chars().take(28).collect::<String>()
                };
                out.push((label, clean_url));
            }
            return;
        }
        if let Some(children) = obj.get("children").and_then(|v| v.as_array()) {
            for ch in children {
                if out.len() >= limit {
                    break;
                }
                collect_bookmarks_from_json(ch, out, limit);
            }
        }
    }
}

pub fn parse_cookies_payload(raw: &str) -> Vec<ImportedCookie> {
    let trimmed = raw.trim();
    let mut out = Vec::new();
    if trimmed.is_empty() {
        return out;
    }
    if trimmed.starts_with('[') || trimmed.starts_with('{') {
        if let Ok(val) = serde_json::from_str::<serde_json::Value>(trimmed) {
            let arr = if let Some(a) = val.as_array() {
                Some(a.clone())
            } else {
                val.get("cookies").and_then(|v| v.as_array()).cloned()
            };
            if let Some(items) = arr {
                for item in items {
                    let name = item
                        .get("name")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string();
                    let value = item
                        .get("value")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .to_string();
                    let domain = item
                        .get("domain")
                        .and_then(|v| v.as_str())
                        .unwrap_or("")
                        .trim()
                        .to_string();
                    let path = item
                        .get("path")
                        .and_then(|v| v.as_str())
                        .unwrap_or("/")
                        .trim()
                        .to_string();
                    let secure = item
                        .get("secure")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    let http_only = item
                        .get("httpOnly")
                        .or_else(|| item.get("http_only"))
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    let expires = item
                        .get("expirationDate")
                        .or_else(|| item.get("expires"))
                        .and_then(|v| v.as_f64());
                    if !name.is_empty() && !domain.is_empty() {
                        out.push(ImportedCookie {
                            name,
                            value,
                            domain,
                            path: if path.is_empty() {
                                "/".to_string()
                            } else {
                                path
                            },
                            secure,
                            http_only,
                            expires,
                        });
                    }
                    if out.len() >= 500 {
                        break;
                    }
                }
                return out;
            }
        }
    }

    for line in trimmed.lines() {
        let l = line.trim();
        if l.is_empty() || l.starts_with('#') {
            continue;
        }
        let cols: Vec<&str> = l.split('\t').collect();
        if cols.len() < 7 {
            continue;
        }
        let domain = cols[0].trim().to_string();
        let path = cols[2].trim().to_string();
        let secure = cols[3].trim().eq_ignore_ascii_case("TRUE");
        let expires = cols[4].trim().parse::<f64>().ok().filter(|v| *v > 0.0);
        let name = cols[5].trim().to_string();
        let value = cols[6].to_string();
        if !name.is_empty() && !domain.is_empty() {
            out.push(ImportedCookie {
                name,
                value,
                domain,
                path: if path.is_empty() {
                    "/".to_string()
                } else {
                    path
                },
                secure,
                http_only: false,
                expires,
            });
        }
        if out.len() >= 500 {
            break;
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_json_and_netscape_cookies() {
        let json_raw = r#"[{"name":"sid","value":"abc","domain":".example.com","secure":true,"httpOnly":true}]"#;
        let parsed = parse_cookies_payload(json_raw);
        assert_eq!(parsed.len(), 1);
        assert_eq!(parsed[0].name, "sid");
        assert!(parsed[0].secure);
        assert!(parsed[0].http_only);

        let netscape_raw = "# Netscape HTTP Cookie File\n.kick.com\tTRUE\t/\tTRUE\t1800000000\ttoken\txyz\n";
        let parsed_txt = parse_cookies_payload(netscape_raw);
        assert_eq!(parsed_txt.len(), 1);
        assert_eq!(parsed_txt[0].domain, ".kick.com");
        assert_eq!(parsed_txt[0].value, "xyz");
    }

    #[test]
    fn collects_safe_bookmarks_only() {
        let data = serde_json::json!({
            "type": "folder",
            "children": [
                { "type": "url", "name": "YouTube", "url": "https://youtube.com" },
                { "type": "url", "name": "Bad", "url": "javascript:alert(1)" }
            ]
        });
        let mut out = Vec::new();
        collect_bookmarks_from_json(&data, &mut out, 10);
        assert_eq!(out.len(), 1);
        assert_eq!(out[0].0, "YouTube");
    }
}
