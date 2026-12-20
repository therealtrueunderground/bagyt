// Shared Tauri build step. The internal package marker is not approved artwork.
use std::fs;

fn main() {
    println!("cargo:rerun-if-changed=../../native/build-host.rs");
    let mut image = Vec::new();
    let mut png = png::Encoder::new(&mut image, 64, 64);
    png.set_color(png::ColorType::Rgba);
    png.set_depth(png::BitDepth::Eight);
    let mut rgba = Vec::with_capacity(64 * 64 * 4);
    for y in 0..64_u8 {
        for x in 0..64_u8 {
            let page = (15..49).contains(&x) && (13..51).contains(&y);
            let line = (21..43).contains(&x) && matches!(y, 23..=25 | 31..=33 | 39..=41);
            rgba.extend_from_slice(if page && !line {
                &[227, 242, 231, 255]
            } else {
                &[25, 65, 69, 255]
            });
        }
    }
    png.write_header().unwrap().write_image_data(&rgba).unwrap();
    let mut ico = vec![0, 0, 1, 0, 1, 0, 64, 64, 0, 0, 1, 0, 32, 0];
    ico.extend_from_slice(&(image.len() as u32).to_le_bytes());
    ico.extend_from_slice(&22_u32.to_le_bytes());
    ico.extend_from_slice(&image);
    fs::create_dir_all("icons").unwrap();
    for (name, bytes) in [("icons/internal.png", image), ("icons/internal.ico", ico)] {
        if fs::read(name).ok().as_ref() != Some(&bytes) {
            fs::write(name, bytes).unwrap();
        }
    }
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
