//! Page zoom is an editor-window preference. Never accept a target label or
//! delegate a generic Webview command to the renderer.
use serde::Serialize;

const ZOOM_STEPS: [u16; 11] = [75, 80, 90, 100, 110, 120, 125, 135, 150, 175, 200];

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct AppliedZoom {
    zoom_percent: u16,
}

fn zoom_factor(label: &str, percent: u16) -> Result<f64, String> {
    if !crate::windows::is_editor_window_label(label)
        || !(label == "main" || label.starts_with("editor-"))
        || !ZOOM_STEPS.contains(&percent)
    {
        return Err("Unsupported interface zoom or window".to_owned());
    }
    Ok(f64::from(percent) / 100.0)
}

#[tauri::command]
pub(crate) fn set_interface_zoom(
    window: tauri::WebviewWindow,
    zoom_percent: u16,
) -> Result<AppliedZoom, String> {
    let factor = zoom_factor(window.label(), zoom_percent)?;
    window.set_zoom(factor).map_err(|error| error.to_string())?;
    Ok(AppliedZoom { zoom_percent })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_editor_windows_can_zoom_and_only_at_known_steps() {
        assert_eq!(zoom_factor("main", 75).unwrap(), 0.75);
        assert_eq!(zoom_factor("editor-4", 125).unwrap(), 1.25);
        assert_eq!(zoom_factor("main", 200).unwrap(), 2.0);
        for percent in [0, 74, 101, 201, u16::MAX] {
            assert!(zoom_factor("main", percent).is_err());
        }
        assert!(zoom_factor("omd-export-pdf", 125).is_err());
        assert!(zoom_factor("aux", 125).is_err());
    }

    #[test]
    fn zoom_acknowledgement_is_camel_case() {
        assert_eq!(
            serde_json::to_string(&AppliedZoom { zoom_percent: 125 }).unwrap(),
            r#"{"zoomPercent":125}"#
        );
    }
}
