// Minimal Tauri 2 desktop shell — zero business logic resides in Rust (Constitution P2).
mod daemon;

use daemon::{
    ensure_daemon_running_and_connect, resolve_config_dir, DaemonConnection, DaemonProcessGuard,
};
use tauri::{Manager, RunEvent};

#[tauri::command]
async fn get_daemon_connection(app: tauri::AppHandle) -> Result<DaemonConnection, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<DaemonProcessGuard>();
        let config_dir = resolve_config_dir()?;
        let env_override = std::env::var("VFLOW_DAEMON_URL").ok();
        let bin_override = std::env::var("VFLOW_BIN").ok();
        ensure_daemon_running_and_connect(
            &state,
            &config_dir,
            env_override.as_deref(),
            bin_override.as_deref(),
        )
    })
    .await
    .map_err(|err| format!("daemon connection task failed: {err}"))?
}

#[tauri::command]
async fn pick_project_folder(app: tauri::AppHandle) -> Result<Option<String>, String> {
    use tauri_plugin_dialog::DialogExt;
    tauri::async_runtime::spawn_blocking(move || {
        let folder = app
            .dialog()
            .file()
            .set_title("Select Git repository folder")
            .blocking_pick_folder();
        folder.map(|fp| {
            fp.clone()
                .into_path()
                .map(|p| p.to_string_lossy().into_owned())
                .unwrap_or_else(|_| fp.to_string())
        })
    })
    .await
    .map_err(|err| format!("folder picker task failed: {err}"))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(DaemonProcessGuard::default())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_daemon_connection,
            pick_project_folder
        ])
        .build(tauri::generate_context!())
        .expect("error while building V-Flow desktop application");

    app.run(|app_handle, event| {
        if let RunEvent::Exit = event {
            app_handle.state::<DaemonProcessGuard>().shutdown();
        }
    });
}
