//! Opaque DOCX destinations minted after a native save picker, owned by WindowAuth.

use std::path::{Path, PathBuf};

const MAX_PENDING_TARGETS: usize = 16;

pub(crate) fn mint(window: &str, picked: &Path) -> Result<String, String> {
    let path = super::assert_export_target_authorized(Some(window), picked)?;
    let mut random = [0_u8; 16];
    getrandom::getrandom(&mut random).map_err(|error| error.to_string())?;
    let id: String = random.iter().map(|byte| format!("{byte:02x}")).collect();
    let mut registry = super::scopes();
    let scope = registry.get_mut(window).ok_or("export window is closed")?;
    if scope.docx_targets.len() >= MAX_PENDING_TARGETS {
        scope.docx_targets.remove(0);
    }
    scope.docx_targets.push((id.clone(), path));
    Ok(id)
}

pub(crate) fn consume(window: &str, id: &str) -> Result<PathBuf, String> {
    let path = {
        let mut registry = super::scopes();
        let scope = registry
            .get_mut(window)
            .ok_or("export target is unavailable")?;
        let index = scope
            .docx_targets
            .iter()
            .position(|(token, _)| token == id)
            .ok_or("export target is unavailable")?;
        scope.docx_targets.remove(index).1
    };
    super::assert_export_target_authorized(Some(window), &path)
}
