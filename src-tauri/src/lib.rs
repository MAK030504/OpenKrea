mod device;
mod files;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("studio")
                .on_navigation(|_, url| {
                    matches!(
                        (url.scheme(), url.host_str()),
                        ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
                    ) || url.as_str() == "about:blank"
                })
                .build(),
        )
        .manage(device::Access::default())
        .manage(files::Export::default())
        .invoke_handler(tauri::generate_handler![
            files::choose_picture,
            files::begin_export,
            files::write_export,
            files::finish_export,
            files::abort_export,
            device::connect,
            device::cancel_connection,
            device::approval_page,
            device::connected,
            device::disconnect,
            device::projects,
            device::download_project,
        ])
        .run(tauri::generate_context!())
        .expect("Could not open OpenKrea");
}
