mod commands;

use std::sync::Arc;

use fitmyfile_core::DecodedImageCache;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(Arc::new(DecodedImageCache::new()))
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            commands::inspect_file,
            commands::preview,
            commands::export,
            commands::list_profiles,
            commands::save_profile,
            commands::delete_profile,
            commands::pdf::read_pdf,
            commands::pdf::save_pdf,
        ])
        .run(tauri::generate_context!())
        .expect("error while running FitMyFile");
}
