use super::{FontMetricOutcome, FontTables};
use objc2_core_foundation::{CFArray, CFString, CFType, CFURL};
use objc2_core_text::{
    CTFont, CTFontCollection, CTFontDescriptor, CTFontManagerCreateFontDescriptorsFromURL,
    CTFontTableOptions,
};

pub(super) fn resolve(name: &str) -> Result<FontMetricOutcome, String> {
    // SAFETY: CoreText owns collection/descriptor lifetimes and the returned
    // font retains its descriptor. No native font bytes or paths cross IPC.
    let collection = unsafe { CTFontCollection::from_available_fonts(None) };
    if let Some(descriptors) = unsafe { collection.matching_font_descriptors() } {
        if let Some(font) = find(&descriptors, name) {
            return metrics(name, &font);
        }
    }
    // CoreText can omit newly installed user fonts from a process's collection.
    // Inspect only OS-owned font directories, never caller-supplied paths.
    let roots = dirs::home_dir()
        .map(|home| home.join("Library/Fonts"))
        .into_iter()
        .chain([std::path::PathBuf::from("/Library/Fonts")]);
    for root in roots {
        let entries = match std::fs::read_dir(root) {
            Ok(entries) => entries,
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => continue,
            Err(error) => return Err(format!("font directory enumeration failed: {error}")),
        };
        for entry in entries {
            let entry = entry.map_err(|error| format!("font directory entry failed: {error}"))?;
            let path = entry.path();
            if !path
                .extension()
                .and_then(|ext| ext.to_str())
                .is_some_and(|ext| {
                    ["ttf", "otf", "ttc"]
                        .iter()
                        .any(|candidate| ext.eq_ignore_ascii_case(candidate))
                })
            {
                continue;
            }
            let Some(url) = CFURL::from_file_path(&path) else {
                continue;
            };
            if let Some(descriptors) = unsafe { CTFontManagerCreateFontDescriptorsFromURL(&url) } {
                if let Some(font) = find(&descriptors, name) {
                    return metrics(name, &font);
                }
            }
        }
    }
    Err(format!("requested family was not found: {name}"))
}

fn find(descriptors: &CFArray, name: &str) -> Option<objc2_core_foundation::CFRetained<CTFont>> {
    // SAFETY: every opaque array element is checked before it is used.
    let entries: &CFArray<CFType> = unsafe { descriptors.cast_unchecked::<CFType>() };
    entries.iter().find_map(|entry| {
        let descriptor = entry.downcast::<CTFontDescriptor>().ok()?;
        let font = unsafe { CTFont::with_font_descriptor(&descriptor, 12.0, std::ptr::null()) };
        let family = unsafe { font.family_name() }.to_string();
        let ps = unsafe { font.post_script_name() }.to_string();
        let full = unsafe { font.full_name() }.to_string();
        let matches = [family, ps.clone(), full]
            .iter()
            .any(|value| value.eq_ignore_ascii_case(name));
        let style = ps.to_ascii_lowercase();
        (matches
            && !style.contains("bold")
            && !style.contains("italic")
            && !style.contains("oblique"))
        .then_some(font)
    })
}

fn metrics(requested: &str, font: &CTFont) -> Result<FontMetricOutcome, String> {
    let table = |tag: &[u8; 4]| -> Result<Vec<u8>, String> {
        let data = unsafe { font.table(u32::from_be_bytes(*tag), CTFontTableOptions(0)) }
            .ok_or("required font table is missing")?;
        // SAFETY: immutable CFData is retained throughout the copy.
        Ok(unsafe { data.as_bytes_unchecked() }.to_vec())
    };
    let tables = FontTables::parse(&table(b"head")?, &table(b"hhea")?, &table(b"OS/2")?)?;
    let family: objc2_core_foundation::CFRetained<CFString> = unsafe { font.family_name() };
    let ps = unsafe { font.post_script_name() }.to_string();
    let single_line_em = tables.single_line()?;
    Ok(FontMetricOutcome::Resolved {
        requested_family: requested.into(),
        family: family.to_string(),
        post_script_name: ps,
        single_line_em,
        source: "fontTables",
        cjk_adjusted: tables.cjk,
    })
}
