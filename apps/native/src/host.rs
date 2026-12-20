use crate::store;
#[cfg(feature = "ai")]
use crate::ai;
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

pub fn run(context: tauri::Context<tauri::Wry>) {
    let builder = tauri::Builder::default().plugin(
        tauri::plugin::Builder::<tauri::Wry>::new("local-document")
            .on_navigation(|_view, url| local_document(url))
            .build(),
    );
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
