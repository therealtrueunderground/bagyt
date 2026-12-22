use crate::store;
#[cfg(feature = "ai")]
use crate::ai;
use tauri::webview::{DownloadEvent, WebviewWindowBuilder};
use tauri::{AppHandle, Manager, Runtime};

#[tauri::command]
async fn project_read<R: Runtime>(
    app: AppHandle<R>,
    slot: String,
    revision: Option<u32>,
) -> store::Result<Option<store::Snapshot>> {
    let dir = app.path().app_local_data_dir().map_err(|_| "storage")?;
    tauri::async_runtime::spawn_blocking(move || {
        store::read_slot(&dir.join("guest"), &slot, revision)
    })
    .await
    .map_err(|_| "storage")?
}

#[tauri::command]
async fn project_list<R: Runtime>(
    app: AppHandle<R>,
    include_trash: Option<bool>,
) -> store::Result<Vec<store::Entry>> {
    let dir = app.path().app_local_data_dir().map_err(|_| "storage")?;
    tauri::async_runtime::spawn_blocking(move || {
        store::list(&dir.join("guest"), include_trash.unwrap_or(false))
    })
    .await
    .map_err(|_| "storage")?
}

#[tauri::command]
async fn project_trash<R: Runtime>(
    app: AppHandle<R>,
    slot: String,
    expected: store::Token,
    title: String,
    trashed: bool,
) -> store::Result<()> {
    let dir = app.path().app_local_data_dir().map_err(|_| "storage")?;
    tauri::async_runtime::spawn_blocking(move || {
        store::set_trash(&dir.join("guest"), &slot, expected, &title, trashed)
    })
    .await
    .map_err(|_| "storage")?
}

#[tauri::command]
async fn project_write<R: Runtime>(
    app: AppHandle<R>,
    slot: String,
    expected: Option<store::Token>,
    document: String,
) -> store::Result<store::Token> {
    let dir = app.path().app_local_data_dir().map_err(|_| "storage")?;
    tauri::async_runtime::spawn_blocking(move || {
        store::write_slot(&dir.join("guest"), &slot, expected, &document)
    })
    .await
    .map_err(|_| "storage")?
}

#[cfg(feature = "ai")]
#[tauri::command]
fn ai_status() -> ai::Status {
    ai::status()
}

#[cfg(feature = "ai")]
#[tauri::command]
async fn ai_ask(request: ai::Ask) -> ai::Result<String> {
    // Log only the short error code, never the key or the conversation.
    ai::ask(&request).await.inspect_err(|code| eprintln!("Bagyt AI: OpenAI request failed ({code})"))
}

fn local_document(url: &tauri::Url) -> bool {
    let expected = if cfg!(any(target_os = "windows", target_os = "android")) {
        ("https", Some("tauri.localhost"))
    } else {
        ("tauri", Some("localhost"))
    };
    (url.scheme(), url.host_str()) == expected
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
}

/// A file made by the application itself. The web view asks to "navigate" to it before saving,
/// so refusing it here silently cancels every export.
fn own_file(url: &tauri::Url) -> bool {
    url.scheme() == "blob"
        && tauri::Url::parse(url.path()).is_ok_and(|inner| local_document(&inner))
}

/// Files go to the system Downloads folder under a free name; the page tells the user where.
fn save_file<R: Runtime>(view: tauri::Webview<R>, event: DownloadEvent<'_>) -> bool {
    match event {
        DownloadEvent::Requested { url, destination } => {
            if !own_file(&url) {
                return false;
            }
            if view.path().download_dir().is_err() {
                let (Ok(home), Some(name)) = (view.path().home_dir(), destination.file_name()) else {
                    return false;
                };
                *destination = home.join(name);
            }
            true
        }
        DownloadEvent::Finished { path, success, .. } => {
            let place = path.filter(|_| success).map(|p| {
                let part = |s: Option<&std::ffi::OsStr>| s.unwrap_or_default().to_string_lossy().into_owned();
                serde_json::json!({ "name": part(p.file_name()), "folder": part(p.parent().and_then(|d| d.file_name())) })
            });
            let detail = place.unwrap_or(serde_json::Value::Null);
            let _ = view.eval(format!(
                "window.dispatchEvent(new CustomEvent('bagyt:file-saved',{{detail:{detail}}}))"
            ));
            true
        }
        _ => true,
    }
}

/// With the proprietary NVIDIA driver, one start in five froze for good: WebKit waited for a frame
/// inside the driver. On a computer with a second graphics card the open driver of that card draws
/// instead. A value set by the user wins, and a computer with NVIDIA alone keeps its only driver.
#[cfg(target_os = "linux")]
fn avoid_nvidia_freeze() {
    use std::path::Path;
    const CHOICE: &str = "__EGL_VENDOR_LIBRARY_FILENAMES";
    const MESA: &str = "/usr/share/glvnd/egl_vendor.d/50_mesa.json";
    let another_card = || {
        std::fs::read_dir("/sys/class/drm").is_ok_and(|cards| {
            cards
                .flatten()
                .filter_map(|card| std::fs::read_to_string(card.path().join("device/vendor")).ok())
                .any(|vendor| matches!(vendor.trim(), "0x8086" | "0x1002"))
        })
    };
    if std::env::var_os(CHOICE).is_none()
        && Path::new("/proc/driver/nvidia/version").exists()
        && Path::new(MESA).exists()
        && another_card()
    {
        std::env::set_var(CHOICE, MESA);
    }
}

pub fn run(context: tauri::Context<tauri::Wry>) {
    // Before anything else starts a thread or a web view.
    #[cfg(target_os = "linux")]
    avoid_nvidia_freeze();
    let builder = tauri::Builder::default().plugin(
        tauri::plugin::Builder::<tauri::Wry>::new("local-document")
            .on_navigation(|_view, url| local_document(url) || own_file(url))
            .build(),
    );
    // Only a window built here can be given a download handler; the configuration marks it.
    let builder = builder.setup(|app| {
        for window in app.config().app.windows.iter().filter(|w| !w.create) {
            WebviewWindowBuilder::from_config(app.handle(), window)?
                .on_download(save_file)
                .build()?;
        }
        Ok(())
    });
    #[cfg(feature = "ai")]
    let builder = builder.invoke_handler(tauri::generate_handler![
        project_read,
        project_write,
        project_list,
        project_trash,
        ai_status,
        ai_ask
    ]);
    #[cfg(not(feature = "ai"))]
    let builder = builder.invoke_handler(tauri::generate_handler![
        project_read,
        project_write,
        project_list,
        project_trash
    ]);
    builder
        .run(context)
        .expect("BAĞYT: native host could not start");
}

#[cfg(test)]
mod tests {
    use super::own_file;

    #[test]
    fn only_files_of_this_application_can_be_saved() {
        let url = |text: &str| tauri::Url::parse(text).unwrap();
        assert!(own_file(&url("blob:tauri://localhost/2f1c")) || cfg!(any(target_os = "windows", target_os = "android")));
        for refused in [
            "blob:https://example.com/2f1c",
            "blob:tauri://localhost.example.com/2f1c",
            "blob:null/2f1c",
            "tauri://localhost/index.html",
            "https://example.com/file.json",
            "data:text/plain,x",
        ] {
            assert!(!own_file(&url(refused)), "{refused}");
        }
    }
}
