#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    bagyt_native::run(tauri::generate_context!());
}
