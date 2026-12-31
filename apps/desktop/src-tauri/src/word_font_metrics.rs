//! Read-only font metadata. Family names never authorize renderer-selected paths.
use serde::Serialize;

#[cfg(windows)]
mod directwrite;
#[cfg(target_os = "macos")]
mod macos;
#[cfg(test)]
mod tests;

const MAX_FAMILIES: usize = 2;
const MAX_FAMILY_CHARS: usize = 128;
const METRIC_CACHE_ENTRIES: usize = 32;
#[cfg(any(target_os = "macos", windows, test))]
const CJK_CODE_PAGES: u32 = (1 << 17) | (1 << 18) | (1 << 19) | (1 << 20);
// Native Word for Mac and Windows probes: gap-free hhea metrics for CJK faces.
#[cfg(any(target_os = "macos", windows, test))]
const CJK_HEIGHT_FACTOR: f64 = 1.3;

#[derive(Clone, Debug, Serialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum FontMetricOutcome {
    #[serde(rename_all = "camelCase")]
    // Keep the IPC schema uniform on hosts without a native resolver.
    #[cfg_attr(not(any(target_os = "macos", windows, test)), allow(dead_code))]
    Resolved {
        requested_family: String,
        family: String,
        post_script_name: String,
        single_line_em: f64,
        source: &'static str,
        cjk_adjusted: bool,
    },
    #[serde(rename_all = "camelCase")]
    Unavailable {
        requested_family: String,
        reason: String,
    },
}

#[tauri::command]
pub async fn get_word_font_metrics(
    families: Vec<String>,
) -> Result<Vec<FontMetricOutcome>, String> {
    validate_families(&families)?;
    tauri::async_runtime::spawn_blocking(move || {
        families.iter().map(|name| resolve_cached(name)).collect()
    })
    .await
    .map_err(|error| format!("font metrics task failed: {error}"))
}

fn resolve_cached(name: &str) -> FontMetricOutcome {
    use std::collections::HashMap;
    use std::sync::{Mutex, OnceLock};
    static CACHE: OnceLock<Mutex<HashMap<String, FontMetricOutcome>>> = OnceLock::new();
    let cache = CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    if let Ok(entries) = cache.lock() {
        if let Some(value) = entries.get(name) {
            return value.clone();
        }
    }
    let value = resolve(name);
    if matches!(value, FontMetricOutcome::Resolved { .. }) {
        if let Ok(mut entries) = cache.lock() {
            if entries.len() >= METRIC_CACHE_ENTRIES {
                entries.clear();
            }
            entries.insert(name.into(), value.clone());
        }
    }
    value
}

fn validate_families(families: &[String]) -> Result<(), String> {
    if families.is_empty() || families.len() > MAX_FAMILIES {
        return Err("expected one or two font families".into());
    }
    if families.iter().any(|name| {
        name.trim().is_empty()
            || name.chars().count() > MAX_FAMILY_CHARS
            || name
                .chars()
                .any(|c| c.is_control() || c == '/' || c == '\\')
    }) {
        return Err("invalid font family name".into());
    }
    Ok(())
}

#[cfg(not(any(target_os = "macos", windows)))]
fn resolve(name: &str) -> FontMetricOutcome {
    FontMetricOutcome::Unavailable {
        requested_family: name.into(),
        reason: "Word font metrics are not available on this platform".into(),
    }
}

#[cfg(any(target_os = "macos", windows))]
fn resolve(name: &str) -> FontMetricOutcome {
    #[cfg(target_os = "macos")]
    let result = macos::resolve(name);
    #[cfg(windows)]
    let result = directwrite::resolve(name);
    result.unwrap_or_else(|reason| FontMetricOutcome::Unavailable {
        requested_family: name.into(),
        reason,
    })
}

#[cfg(any(target_os = "macos", windows, test))]
#[derive(Debug)]
struct FontTables {
    em: u16,
    hhea: (i16, i16, i16),
    typo: (i16, i16, i16),
    win: (u16, u16),
    use_typo: bool,
    cjk: bool,
}

#[cfg(any(target_os = "macos", windows, test))]
impl FontTables {
    fn parse(head: &[u8], hhea: &[u8], os2: &[u8]) -> Result<Self, String> {
        fn u16_at(bytes: &[u8], at: usize) -> Result<u16, String> {
            let pair = bytes.get(at..at + 2).ok_or("truncated font metric table")?;
            Ok(u16::from_be_bytes([pair[0], pair[1]]))
        }
        let triplet = |bytes: &[u8], at| -> Result<_, String> {
            Ok((
                u16_at(bytes, at)? as i16,
                u16_at(bytes, at + 2)? as i16,
                u16_at(bytes, at + 4)? as i16,
            ))
        };
        let em = u16_at(head, 18)?;
        if em == 0 {
            return Err("zero font units per em".into());
        }
        let pages = if u16_at(os2, 0)? >= 1 {
            let bytes = os2.get(78..82).ok_or("truncated font code pages")?;
            u32::from_be_bytes([bytes[0], bytes[1], bytes[2], bytes[3]])
        } else {
            0
        };
        Ok(Self {
            em,
            hhea: triplet(hhea, 4)?,
            typo: triplet(os2, 68)?,
            win: (u16_at(os2, 74)?, u16_at(os2, 76)?),
            use_typo: u16_at(os2, 62)? & 128 != 0,
            cjk: pages & CJK_CODE_PAGES != 0,
        })
    }

    fn single_line(&self) -> Result<f64, String> {
        let em = f64::from(self.em);
        let (a, d, gap) = self.hhea;
        let height = if self.cjk {
            // CJK layout uses hhea, even when OS/2 differs, and excludes lineGap.
            // The common factor is independent of family name and glyph ink.
            if a < 0 || d > 0 {
                return Err("invalid CJK vertical metrics".into());
            }
            (f64::from(a) - f64::from(d)) * CJK_HEIGHT_FACTOR
        } else if self.use_typo {
            f64::from(self.typo.0) - f64::from(self.typo.1) + f64::from(self.typo.2)
        } else {
            let win_height = f64::from(self.win.0) + f64::from(self.win.1);
            let external = (f64::from(a) - f64::from(d) + f64::from(gap) - win_height).max(0.0);
            win_height + external
        };
        let ratio = height / em;
        if !(0.5..=4.0).contains(&ratio) {
            return Err("unsupported font vertical metrics".into());
        }
        Ok(ratio)
    }
}
