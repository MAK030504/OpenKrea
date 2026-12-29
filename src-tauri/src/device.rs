// The OAuth device secret and access token never cross the webview boundary.
// The native client contacts only the HTTPS origin typed by the user.
use std::{sync::Mutex, time::{Duration, Instant}};
use base64::{Engine, engine::general_purpose::STANDARD};
use oauth2::{
    basic::BasicClient, reqwest, ClientId, DeviceAuthorizationUrl, Scope,
    StandardDeviceAuthorizationResponse, TokenResponse, TokenUrl,
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use tauri::{AppHandle, State, ipc::{Channel, Response}};
use tauri_plugin_opener::OpenerExt;
use tokio::sync::oneshot;

const ADDRESS: &str = "Enter the secure link to your team's OpenKrea workspace.";
const NETWORK: &str = "Could not reach your workspace. Check the link and your connection.";
const EXPIRED: &str = "Access has ended. Connect to your workspace again.";
const CANCELLED: &str = "Connection cancelled.";
type Result<T> = std::result::Result<T, &'static str>;

#[derive(Clone)]
struct Grant {
    origin: String,
    token: String,
    expires: Instant,
}

struct Pending {
    attempt: String,
    origin: String,
    _cancel: oneshot::Sender<()>,
}

#[derive(Default)]
struct Connection {
    pending: Option<Pending>,
    grant: Option<Grant>,
}

#[derive(Default)]
pub struct Access(Mutex<Connection>);

impl Access {
    fn session(&self) -> Result<Grant> {
        let mut state = self.0.lock().map_err(|_| EXPIRED)?;
        if state.grant.as_ref().is_some_and(|g| g.expires <= Instant::now()) {
            state.grant = None;
        }
        state.grant.clone().ok_or(EXPIRED)
    }
}

fn client() -> Result<reqwest::Client> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(30))
        .build().map_err(|_| NETWORK)
}

async fn authorize(origin: &str, prompt: Channel<String>) -> Result<Grant> {
    let http = client()?;
    let oauth = BasicClient::new(ClientId::new("openkrea-native".into()))
        .set_token_uri(TokenUrl::new(format!("{origin}/api/device/token")).map_err(|_| ADDRESS)?)
        .set_device_authorization_url(
            DeviceAuthorizationUrl::new(format!("{origin}/api/device/code")).map_err(|_| ADDRESS)?
        );
    let details: StandardDeviceAuthorizationResponse = oauth.exchange_device_code()
        .add_scope(Scope::new("projects.read".into()))
        .request_async(&http).await.map_err(|_| NETWORK)?;
    let code = details.user_code().secret();
    if details.verification_uri().as_str() != format!("{origin}/#/app")
        || code.len() != 11 || !code.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        || details.interval().as_secs() != 5 || details.expires_in().as_secs() != 300
    {
        return Err(ADDRESS);
    }
    prompt.send(code.clone()).map_err(|_| CANCELLED)?;
    let reply = oauth.exchange_device_access_token(&details)
        .request_async(&http, tokio::time::sleep, None).await
        .map_err(|_| "Approval was declined or the code expired. Request a new code to try again.")?;
    let token = reply.access_token().secret();
    let seconds = reply.expires_in().ok_or(EXPIRED)?.as_secs();
    if !(1..=3600).contains(&seconds) || !token.starts_with("od_") || token.len() != 46 {
        return Err(EXPIRED);
    }
    Ok(Grant {
        origin: origin.into(), token: token.clone(),
        expires: Instant::now() + Duration::from_secs(seconds),
    })
}

#[tauri::command]
pub async fn connect(
    state: State<'_, Access>, address: String, attempt: String, prompt: Channel<String>,
) -> Result<()> {
    let url = reqwest::Url::parse(address.trim()).map_err(|_| ADDRESS)?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some()
        || url.path() != "/" || url.query().is_some() || url.fragment().is_some()
    {
        return Err(ADDRESS);
    }
    let origin = url.origin().ascii_serialization();
    let (cancel, cancelled) = oneshot::channel();
    {
        let mut conn = state.0.lock().map_err(|_| CANCELLED)?;
        if conn.grant.as_ref().is_some_and(|g| g.expires > Instant::now()) {
            return Err("Disconnect the current workspace first.");
        }
        conn.pending = Some(Pending { attempt: attempt.clone(), origin: origin.clone(), _cancel: cancel });
    }
    let grant = tokio::select! {
        _ = cancelled => return Err(CANCELLED),
        result = authorize(&origin, prompt) => result,
    };
    let mut conn = state.0.lock().map_err(|_| CANCELLED)?;
    if conn.pending.as_ref().is_none_or(|p| p.attempt != attempt) {
        return Err(CANCELLED);
    }
    conn.pending = None;
    conn.grant = Some(grant?);
    Ok(())
}

#[tauri::command]
pub fn cancel_connection(state: State<'_, Access>, attempt: String) -> Result<()> {
    let mut conn = state.0.lock().map_err(|_| CANCELLED)?;
    if conn.pending.as_ref().is_some_and(|p| p.attempt == attempt) {
        conn.pending = None;
    }
    Ok(())
}

#[tauri::command]
pub async fn approval_page(app: AppHandle, state: State<'_, Access>) -> Result<()> {
    let origin = state.0.lock().map_err(|_| CANCELLED)?
        .pending.as_ref().ok_or(CANCELLED)?.origin.clone();
    app.opener().open_url(format!("{origin}/#/app"), None::<&str>)
        .map_err(|_| "Open My devices in your workspace browser and enter this code.")
}

#[tauri::command]
pub fn connected(state: State<'_, Access>) -> Option<String> {
    state.session().ok().map(|g| g.origin)
}

#[tauri::command]
pub async fn disconnect(state: State<'_, Access>) -> Result<()> {
    let grant = state.0.lock().map_err(|_| EXPIRED)?.grant.take().ok_or(EXPIRED)?;
    let response = client()?.post(format!("{}/api/device/disconnect", grant.origin))
        .bearer_auth(grant.token).header("content-type", "application/json")
        .body("{}").send().await;
    match response {
        Ok(r) if r.status().is_success() || r.status().as_u16() == 401 => Ok(()),
        _ => Err("Disconnected here. Remove this device in your workspace browser to revoke its access now."),
    }
}

async fn get<T: DeserializeOwned>(state: &Access, path: &str) -> Result<T> {
    let grant = state.session()?;
    let mut response = client()?.get(format!("{}/api/projects{path}", grant.origin))
        .bearer_auth(&grant.token).send().await.map_err(|_| NETWORK)?;
    if matches!(response.status().as_u16(), 401 | 403) {
        let mut conn = state.0.lock().map_err(|_| EXPIRED)?;
        if conn.grant.as_ref().is_some_and(|g| g.token == grant.token) {
            conn.grant = None;
        }
        return Err(EXPIRED);
    }
    if !response.status().is_success() {
        return Err("Could not open this project. Refresh your list and try again.");
    }
    let mut bytes = Vec::new();
    while let Some(part) = response.chunk().await.map_err(|_| NETWORK)? {
        if bytes.len() + part.len() > 16 * 1024 * 1024 {
            return Err("This project is too large. Open it in your workspace browser.");
        }
        bytes.extend_from_slice(&part);
    }
    if state.session()?.token != grant.token { return Err(EXPIRED) }
    serde_json::from_slice(&bytes).map_err(|_| NETWORK)
}

#[derive(Deserialize, Serialize)]
pub struct Project {
    id: String,
    name: String,
    revision: u32,
}

#[derive(Deserialize)]
struct ProjectList {
    projects: Vec<Project>,
}

#[derive(Deserialize)]
struct Archive {
    archive: String,
}

#[tauri::command]
pub async fn projects(state: State<'_, Access>) -> Result<Vec<Project>> {
    Ok(get::<ProjectList>(&state, "").await?.projects)
}

#[tauri::command]
pub async fn download_project(state: State<'_, Access>, id: String, revision: u32) -> Result<Response> {
    if id.len() != 36 || !id.bytes().all(|b| b.is_ascii_hexdigit() || b == b'-') || revision == 0 {
        return Err("Choose a saved project.");
    }
    let file: Archive = get(&state, &format!("/{id}/file/{revision}")).await?;
    let bytes = STANDARD.decode(file.archive).map_err(|_| NETWORK)?;
    Ok(Response::new(bytes))
}
