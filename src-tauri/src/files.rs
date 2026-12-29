// The webview can only read one picked picture or stream an export to the
// current Save dialog destination. No path or directory is accepted over IPC.
use std::{borrow::Cow, fs::File, io::{Read, Write}, sync::Mutex};
use base64::{Engine, engine::general_purpose::STANDARD};
use tauri::{AppHandle, State, ipc::{InvokeBody, Request, Response}};
use tauri_plugin_dialog::{DialogExt, FilePath};
use tauri_plugin_fs::{FsExt, OpenOptions};

const MAX_PICTURE: u64 = 25 * 1024 * 1024;
const READ_ERROR: &str = "Could not read that picture. Choose a local copy.";
const WRITE_ERROR: &str = "Could not finish saving. Check free space and choose a writable folder.";

struct Selection(AppHandle, FilePath);

impl Selection {
    fn open(&self, options: OpenOptions) -> std::io::Result<File> {
        self.0.fs().open(self.1.clone(), options)
    }
}

#[cfg(target_os = "ios")]
impl Drop for Selection {
    fn drop(&mut self) {
        let _ = self.0.fs().stop_accessing_security_scoped_resource(self.1.clone());
    }
}

#[tauri::command]
pub async fn choose_picture(app: AppHandle) -> Result<Response, &'static str> {
    tauri::async_runtime::spawn_blocking(move || {
        let picked = app.dialog().file()
            .add_filter("Picture", &["png", "jpg", "jpeg", "webp"])
            .blocking_pick_file();
        let Some(path) = picked else { return Ok(Response::new(Vec::<u8>::new())) };
        let selection = Selection(app, path);
        let mut options = OpenOptions::new();
        options.read(true);
        let mut bytes = Vec::new();
        selection.open(options).map_err(|_| READ_ERROR)?
            .take(MAX_PICTURE + 1).read_to_end(&mut bytes).map_err(|_| READ_ERROR)?;
        if bytes.is_empty() || bytes.len() as u64 > MAX_PICTURE {
            return Err("Choose a PNG, JPEG or WebP up to 25 MB.");
        }
        Ok(Response::new(bytes))
    }).await.map_err(|_| READ_ERROR)?
}

// A desktop Save dialog can point at an existing document. Replace it only
// after every byte is present. Mobile pickers supply scoped documents or
// content URIs, so retain their open file and grant until the last write.
struct Transfer {
    file: File,
    remaining: u64,
    #[cfg(desktop)]
    destination: (tempfile::TempPath, std::path::PathBuf),
    #[cfg(mobile)]
    _selection: Selection,
}

impl Transfer {
    #[cfg(desktop)]
    fn create(_app: AppHandle, path: FilePath, remaining: u64) -> Result<Self, &'static str> {
        let target = path.into_path().map_err(|_| WRITE_ERROR)?;
        let dir = target.parent().ok_or(WRITE_ERROR)?;
        let temp = tempfile::NamedTempFile::new_in(dir).map_err(|_| WRITE_ERROR)?;
        let (file, temp_path) = temp.into_parts();
        Ok(Self { file, remaining, destination: (temp_path, target) })
    }

    #[cfg(mobile)]
    fn create(app: AppHandle, path: FilePath, remaining: u64) -> Result<Self, &'static str> {
        let selection = Selection(app, path);
        let mut options = OpenOptions::new();
        options.write(true).create(true).truncate(true);
        let file = selection.open(options).map_err(|_| WRITE_ERROR)?;
        Ok(Self { file, remaining, _selection: selection })
    }

    fn finish(mut self) -> Result<(), &'static str> {
        if self.remaining != 0 { return Err(WRITE_ERROR) }
        self.file.flush().map_err(|_| WRITE_ERROR)?;
        #[cfg(desktop)]
        {
            self.file.sync_all().map_err(|_| WRITE_ERROR)?;
            drop(self.file);
            let (temporary, destination) = self.destination;
            temporary.persist(destination).map_err(|_| WRITE_ERROR)?;
        }
        Ok(())
    }
}

#[derive(Default)]
pub struct Export(Mutex<Option<Transfer>>);

#[tauri::command]
pub async fn begin_export(
    app: AppHandle, state: State<'_, Export>, name: String, size: u64,
) -> Result<Option<&'static str>, &'static str> {
    if size == 0 { return Err("This export is empty. Create the file again.") }
    let file = tauri::async_runtime::spawn_blocking(move || {
        let safe: String = name.chars().take(160)
            .map(|c| if c.is_alphanumeric() || ".-_ ".contains(c) { c } else { '_' }).collect();
        let mut dialog = app.dialog().file().set_file_name(format!("openkrea-{safe}"));
        if let Some((_, ext)) = safe.rsplit_once('.').filter(|(_, ext)| !ext.is_empty()) {
            dialog = dialog.add_filter("Export", &[ext]);
        }
        let Some(path) = dialog.blocking_save_file() else { return Ok(None) };
        Transfer::create(app, path, size).map(Some)
    }).await.map_err(|_| WRITE_ERROR)??;
    let opened = file.is_some();
    *state.0.lock().map_err(|_| WRITE_ERROR)? = file;
    Ok(opened.then_some(if cfg!(target_os = "android") { "json" } else { "raw" }))
}

#[tauri::command]
pub async fn write_export(state: State<'_, Export>, request: Request<'_>) -> Result<(), &'static str> {
    let mut active = state.0.lock().map_err(|_| WRITE_ERROR)?;
    let transfer = active.as_mut().ok_or(WRITE_ERROR)?;
    let bytes = match request.body() {
        InvokeBody::Raw(bytes) => Cow::Borrowed(bytes.as_slice()),
        // Android's WebView only accepts JSON request bodies.
        InvokeBody::Json(value) => {
            let data = value["base64"].as_str().ok_or(WRITE_ERROR)?;
            Cow::Owned(STANDARD.decode(data).map_err(|_| WRITE_ERROR)?)
        }
    };
    if bytes.len() > 1024 * 1024 || bytes.len() as u64 > transfer.remaining {
        return Err(WRITE_ERROR);
    }
    transfer.file.write_all(&bytes).map_err(|_| WRITE_ERROR)?;
    transfer.remaining -= bytes.len() as u64;
    Ok(())
}

#[tauri::command]
pub async fn finish_export(state: State<'_, Export>) -> Result<(), &'static str> {
    let transfer = state.0.lock().map_err(|_| WRITE_ERROR)?.take().ok_or(WRITE_ERROR)?;
    transfer.finish()
}

#[tauri::command]
pub fn abort_export(state: State<'_, Export>) -> Result<(), &'static str> {
    *state.0.lock().map_err(|_| WRITE_ERROR)? = None;
    Ok(())
}
