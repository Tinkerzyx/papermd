use super::*;
use std::io::Write;

fn document() -> Vec<u8> {
    let mut zip = zip::ZipWriter::new(Cursor::new(Vec::new()));
    for (name, body) in [
        ("[Content_Types].xml", "wordprocessingml.document.main+xml"),
        ("word/document.xml", "<w:document/>"),
        ("_rels/.rels", "officeDocument"),
    ] {
        zip.start_file(name, zip::write::SimpleFileOptions::default())
            .unwrap();
        zip.write_all(body.as_bytes()).unwrap();
    }
    zip.finish().unwrap().into_inner()
}

#[test]
fn target_wire_names_are_camel_case() {
    let json = serde_json::to_string(&DocxTarget {
        target_id: "opaque".into(),
        file_name: "paper.docx".into(),
    })
    .unwrap();
    assert!(json.contains("\"targetId\""));
    assert!(json.contains("\"fileName\""));
    assert!(!json.contains("target_id"));
}

#[test]
fn rejects_invalid_containers_and_missing_required_parts() {
    assert!(validate_docx(b"not a document").is_err());
    assert!(validate_docx(&document()).is_ok());
}

#[test]
fn write_requires_a_native_window_grant_and_consumes_the_opaque_target() {
    let directory = tempfile::tempdir().unwrap();
    let target = directory.path().join("paper.docx");
    let window = format!("docx-test-{}", directory.path().display());
    // A fresh ZIP can have different entry timestamps. Compare the exact input.
    let expected = document();
    let data = base64::engine::general_purpose::STANDARD.encode(&expected);
    assert!(crate::auth_scope::docx::mint(&window, &target).is_err());
    assert!(write_authorized(&window, "forged", &data).is_err());
    assert!(!target.exists());
    crate::auth_scope::authorize_export_target(&window, &target).unwrap();
    let id = crate::auth_scope::docx::mint(&window, &target).unwrap();
    assert!(write_authorized("different-window", &id, &data).is_err());
    write_authorized(&window, &id, &data).unwrap();
    assert_eq!(std::fs::read(&target).unwrap(), expected);
    assert!(write_authorized(&window, &id, &data).is_err());
    let id = crate::auth_scope::docx::mint(&window, &target).unwrap();
    crate::auth_scope::revoke_window(&window);
    assert!(write_authorized(&window, &id, &data).is_err());
}

#[test]
fn invalid_document_keeps_the_previous_file_intact() {
    let directory = tempfile::tempdir().unwrap();
    let target = directory.path().join("paper.docx");
    std::fs::write(&target, b"previous document").unwrap();
    let window = format!("docx-invalid-{}", directory.path().display());
    crate::auth_scope::authorize_export_target(&window, &target).unwrap();
    let id = crate::auth_scope::docx::mint(&window, &target).unwrap();
    assert!(write_authorized(&window, &id, "bm90LWRvY3g=").is_err());
    assert_eq!(std::fs::read(&target).unwrap(), b"previous document");
    crate::auth_scope::revoke_window(&window);
}
