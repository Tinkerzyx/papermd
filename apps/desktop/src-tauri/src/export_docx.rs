//! Narrow DOCX export effects; the renderer holds an opaque save destination only.

use base64::Engine;
use serde::Serialize;
use std::io::{Cursor, Read};
use std::path::Path;

pub(crate) const MAX_DOCX_BYTES: usize = 32 * 1024 * 1024;
const MAX_PART_BYTES: u64 = 16 * 1024 * 1024;
const MAX_DOCX_PARTS: usize = 4096;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocxTarget {
    pub target_id: String,
    pub file_name: String,
}

#[tauri::command]
pub async fn pick_docx_export_target(
    app: tauri::AppHandle,
    window: tauri::WebviewWindow,
    default_path: Option<String>,
) -> Result<Option<DocxTarget>, String> {
    let path = crate::dialogs::pick_export_path(
        app,
        window.clone(),
        "docx".into(),
        default_path,
        Some("Word (.docx)".into()),
    )
    .await?;
    let Some(path) = path else { return Ok(None) };
    let target = Path::new(&path);
    Ok(Some(DocxTarget {
        target_id: crate::auth_scope::docx::mint(window.label(), target)?,
        file_name: target
            .file_name()
            .ok_or("invalid export name")?
            .to_string_lossy()
            .into_owned(),
    }))
}

#[tauri::command]
pub async fn write_docx_export(
    window: tauri::WebviewWindow,
    target_id: String,
    docx_base64: String,
) -> Result<(), String> {
    let label = window.label().to_owned();
    tauri::async_runtime::spawn_blocking(move || write_authorized(&label, &target_id, &docx_base64))
        .await
        .map_err(|error| format!("DOCX write task failed: {error}"))?
}

pub(crate) fn write_authorized(window: &str, id: &str, data: &str) -> Result<(), String> {
    let target = crate::auth_scope::docx::consume(window, id)?;
    if data.len() > MAX_DOCX_BYTES.div_ceil(3) * 4 {
        return Err("DOCX exceeds export size limit".into());
    }
    let bytes = base64::engine::general_purpose::STANDARD
        .decode(data)
        .map_err(|_| "invalid DOCX encoding")?;
    validate_docx(&bytes)?;
    if !crate::scoped_io::has_extension(&target, &["docx"]) {
        return Err("DOCX target must end in .docx".into());
    }
    if let Ok(metadata) = std::fs::symlink_metadata(&target) {
        if !metadata.is_file() || metadata.file_type().is_symlink() {
            return Err("DOCX target must be a regular file".into());
        }
    }
    crate::auth_scope::assert_export_target_authorized(Some(window), &target)?;
    crate::atomic_write(&target, &bytes)
}

pub(crate) fn validate_docx(bytes: &[u8]) -> Result<(), String> {
    if bytes.len() > MAX_DOCX_BYTES {
        return Err("DOCX exceeds export size limit".into());
    }
    let mut archive =
        zip::ZipArchive::new(Cursor::new(bytes)).map_err(|_| "invalid DOCX container")?;
    if archive.len() > MAX_DOCX_PARTS {
        return Err("too many DOCX parts".into());
    }
    for (name, expected) in [
        ("[Content_Types].xml", "wordprocessingml.document.main+xml"),
        ("word/document.xml", ":document"),
        ("_rels/.rels", "officeDocument"),
    ] {
        let part = archive
            .by_name(name)
            .map_err(|_| format!("missing DOCX part: {name}"))?;
        if part.size() > MAX_PART_BYTES {
            return Err("DOCX XML part exceeds export size limit".into());
        }
        let mut xml = String::new();
        part.take(MAX_PART_BYTES + 1)
            .read_to_string(&mut xml)
            .map_err(|_| "invalid DOCX XML")?;
        if !xml.contains(expected) {
            return Err(format!("invalid DOCX part: {name}"));
        }
    }
    Ok(())
}

#[cfg(test)]
#[path = "export_docx_tests.rs"]
mod tests;
