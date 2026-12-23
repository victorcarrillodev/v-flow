// Minimal Tauri 2 desktop shell — zero business logic resides in Rust (Constitution P2).
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .run(tauri::generate_context!())
        .expect("error while running V-Flow desktop application");
}
