// Shared Tauri build step.

fn main() {
    println!("cargo:rerun-if-changed=../../native/build-host.rs");
    // The OpenAI tutor bridge exists only in the Desktop host (feature "ai").
    const PROJECT: &[&str] = &["project_read", "project_write", "project_list", "project_trash"];
    const DESKTOP: &[&str] = &[
        "project_read",
        "project_write",
        "project_list",
        "project_trash",
        "ai_status",
        "ai_ask",
    ];
    let desktop = std::env::var("CARGO_PKG_NAME").as_deref() == Ok("bagyt-desktop");
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(if desktop { DESKTOP } else { PROJECT }),
    ))
    .expect("build BAĞYT permissions and packaged resources");
}
