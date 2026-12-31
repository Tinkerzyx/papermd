//! Match the requested family in the system collection without font fallback.
use super::{FontMetricOutcome, FontTables};
use crate::fonts::{preferred_name, system_font_collection};
use std::ptr::null_mut;
use windows::core::{BOOL, HSTRING};
use windows::Win32::Graphics::DirectWrite::{
    IDWriteFontFace, DWRITE_FONT_SIMULATIONS_NONE, DWRITE_FONT_STRETCH_NORMAL,
    DWRITE_FONT_STYLE_NORMAL, DWRITE_FONT_WEIGHT_NORMAL,
    DWRITE_INFORMATIONAL_STRING_POSTSCRIPT_NAME,
};

pub(super) fn resolve(name: &str) -> Result<FontMetricOutcome, String> {
    let collection = system_font_collection().map_err(|e| e.to_string())?;
    let mut index = 0;
    let mut exists = BOOL::default();
    // SAFETY: the UTF-16 name and out-parameters live through the call. The
    // native lookup accepts localized family names and reports absence explicitly.
    unsafe { collection.FindFamilyName(&HSTRING::from(name), &mut index, &mut exists) }
        .map_err(|e| e.to_string())?;
    if !exists.as_bool() {
        return Err(format!("requested family was not found: {name}"));
    }
    // SAFETY: DirectWrite returned this index for the retained collection.
    let family = unsafe { collection.GetFontFamily(index) }.map_err(|e| e.to_string())?;
    let names = unsafe { family.GetFamilyNames() }.map_err(|e| e.to_string())?;
    let display = preferred_name(&names).ok_or("missing font family name")?;
    let font = unsafe {
        family.GetFirstMatchingFont(
            DWRITE_FONT_WEIGHT_NORMAL,
            DWRITE_FONT_STRETCH_NORMAL,
            DWRITE_FONT_STYLE_NORMAL,
        )
    }
    .map_err(|e| e.to_string())?;
    // DirectWrite can return the nearest face, including a simulated style.
    if unsafe {
        font.GetSimulations() != DWRITE_FONT_SIMULATIONS_NONE
            || font.GetStyle() != DWRITE_FONT_STYLE_NORMAL
            || font.GetWeight() != DWRITE_FONT_WEIGHT_NORMAL
    } {
        return Err(format!("regular face was not found: {name}"));
    }
    let mut ps_names = None;
    // SAFETY: both outputs are local and initialized. The returned interface
    // retains the strings independently of the font object.
    unsafe {
        font.GetInformationalStrings(
            DWRITE_INFORMATIONAL_STRING_POSTSCRIPT_NAME,
            &mut ps_names,
            &mut exists,
        )
    }
    .map_err(|e| e.to_string())?;
    let post_script_name = ps_names
        .as_ref()
        .and_then(preferred_name)
        .ok_or("missing PostScript name")?;
    let face = unsafe { font.CreateFontFace() }.map_err(|e| e.to_string())?;
    let tables = FontTables::parse(
        &read_table(&face, b"head")?,
        &read_table(&face, b"hhea")?,
        &read_table(&face, b"OS/2")?,
    )?;
    Ok(FontMetricOutcome::Resolved {
        requested_family: name.into(),
        family: display,
        post_script_name,
        single_line_em: tables.single_line()?,
        source: "fontTables",
        cjk_adjusted: tables.cjk,
    })
}

fn read_table(face: &IDWriteFontFace, tag: &[u8; 4]) -> Result<Vec<u8>, String> {
    // OS/2 code page range 1 is the last field consumed by FontTables.
    const METRIC_PREFIX_BYTES: usize = 82;
    let mut data = null_mut();
    let mut size = 0;
    let mut context = null_mut();
    let mut exists = BOOL::default();
    // SAFETY: the face outlives the borrowed table. DirectWrite uses little
    // endian tags, while the actual OpenType table contents remain big endian.
    unsafe {
        face.TryGetFontTable(
            u32::from_le_bytes(*tag),
            &mut data,
            &mut size,
            &mut context,
            &mut exists,
        )
    }
    .map_err(|e| e.to_string())?;
    if !exists.as_bool() {
        return Err("required font table is missing".into());
    }
    let bytes = if data.is_null() || size == 0 {
        Err("empty font metric table".into())
    } else {
        let len = (size as usize).min(METRIC_PREFIX_BYTES);
        // SAFETY: read at most the returned byte count before releasing the context.
        Ok(unsafe { std::slice::from_raw_parts(data.cast::<u8>(), len) }.to_vec())
    };
    // SAFETY: exactly one release on the same face for each successful lookup.
    unsafe { face.ReleaseFontTable(context) };
    bytes
}
