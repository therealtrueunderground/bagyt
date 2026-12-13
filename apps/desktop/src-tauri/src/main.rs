#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    bagyt_native::run(tauri::generate_context!());
}
