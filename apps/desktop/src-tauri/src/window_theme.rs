//! Native theme argument decoding, shared by startup and renderer updates.

pub(crate) fn window_theme_from_arg(value: &str) -> Result<tauri::Theme, String> {
    match value {
        "light" => Ok(tauri::Theme::Light),
        "dark" => Ok(tauri::Theme::Dark),
        other => Err(format!("unknown theme: {other}")),
    }
}

// The in-app theme toggle only flips a DOM attribute; the native title bar
// follows the window's own appearance, so the resolved theme must be pushed
// here. `None` (frontend "system") removes the override so the window keeps
// following the OS appearance. Window mutation stays on the main thread, which
// is why this command is deliberately sync like the menu setters.
#[tauri::command]
pub(crate) fn set_window_theme(
    window: tauri::WebviewWindow,
    theme: Option<String>,
) -> Result<(), String> {
    let theme = match theme {
        Some(value) => Some(window_theme_from_arg(&value)?),
        None => None,
    };
    window.set_theme(theme).map_err(|e| e.to_string())
}
