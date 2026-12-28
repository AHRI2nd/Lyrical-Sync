use reqwest::Client;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

static OAUTH_SERVER: crate::oauth_listener::OAuthServer = crate::oauth_listener::OAuthServer::new();
static PENDING_REFRESH_TOKENS: OnceLock<Mutex<HashMap<String, (String, std::time::Instant)>>> =
    OnceLock::new();
static ACTIVE_OAUTH_STATE: OnceLock<Mutex<Option<String>>> = OnceLock::new();
const PENDING_REFRESH_TOKEN_TTL: Duration = Duration::from_secs(120);
const MAX_PENDING_REFRESH_TOKENS: usize = 8;
const MAX_LEGACY_TOKEN_BYTES: u64 = 64 * 1024;

fn token_path(app: &AppHandle) -> Result<std::path::PathBuf, String> {
    app.path().app_data_dir()
        .map(|d| d.join("spotify_token.dat"))
        .map_err(|e| e.to_string())
}

const KEYRING_SERVICE: &str = "Lyrical Sync";
const KEYRING_USER: &str = "spotify_refresh_token";
const TOKEN_REQUEST_TIMEOUT: Duration = Duration::from_secs(15);
const MAX_OAUTH_ERROR_BODY_BYTES: usize = 16 * 1024;

#[derive(Deserialize)]
struct SpotifyOAuthError {
    error: String,
}

fn is_invalid_grant_error_body(body: &[u8]) -> bool {
    if body.len() > MAX_OAUTH_ERROR_BODY_BYTES {
        return false;
    }
    serde_json::from_slice::<SpotifyOAuthError>(body)
        .is_ok_and(|error| error.error == "invalid_grant")
}

async fn response_is_invalid_grant(mut response: reqwest::Response) -> bool {
    if response
        .content_length()
        .is_some_and(|length| length > MAX_OAUTH_ERROR_BODY_BYTES as u64)
    {
        return false;
    }
    let mut body = Vec::new();
    loop {
        let chunk = match response.chunk().await {
            Ok(Some(chunk)) => chunk,
            Ok(None) => break,
            Err(_) => return false,
        };
        let Some(next_length) = body.len().checked_add(chunk.len()) else {
            return false;
        };
        if next_length > MAX_OAUTH_ERROR_BODY_BYTES {
            return false;
        }
        body.extend_from_slice(&chunk);
    }
    is_invalid_grant_error_body(&body)
}

fn token_client() -> Result<Client, String> {
    Client::builder()
        .timeout(TOKEN_REQUEST_TIMEOUT)
        .build()
        .map_err(|e| format!("Spotify token client initialization failed: {e}"))
}

// `npm run tauri dev`는 재빌드마다 서명(identity)이 바뀌어 매번 키체인 접근 허가를
// 새로 물어봄 → 개발 빌드에서는 키체인을 건너뛰고 평문 파일로만 저장(배포용 release
// 빌드는 서명이 안정적이므로 키체인을 그대로 사용).
fn keyring_entry() -> Result<keyring::Entry, keyring::Error> {
    if cfg!(debug_assertions) {
        return Err(keyring::Error::NoEntry);
    }
    keyring::Entry::new(KEYRING_SERVICE, KEYRING_USER)
}

/// Returned to TypeScript via Tauri (camelCase)
#[derive(Serialize, Debug)]
#[serde(rename_all = "camelCase")]
pub struct TokenResponse {
    pub access_token: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub refresh_token_handle: Option<String>,
    pub expires_in: u64,
}

/// Spotify API response (snake_case)
#[derive(Deserialize)]
struct SpotifyApiToken {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: u64,
}

fn register_pending_refresh_token(token: String) -> Result<String, String> {
    let now = std::time::Instant::now();
    use base64::Engine;
    let mut random = [0u8; 32];
    getrandom::fill(&mut random).map_err(|error| format!("Could not create a secure credential handle: {error}"))?;
    let handle = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(random);
    let pending = PENDING_REFRESH_TOKENS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut pending = pending.lock().unwrap_or_else(|error| error.into_inner());
    pending.retain(|_, (_, expires_at)| *expires_at > now);
    if pending.len() >= MAX_PENDING_REFRESH_TOKENS {
        return Err("Too many pending Spotify login credentials".into());
    }
    pending.insert(handle.clone(), (token, now + PENDING_REFRESH_TOKEN_TTL));
    Ok(handle)
}

fn set_active_oauth_state(state: String) {
    let active = ACTIVE_OAUTH_STATE.get_or_init(|| Mutex::new(None));
    *active.lock().unwrap_or_else(|error| error.into_inner()) = Some(state);
}

fn active_oauth_state_matches(state: &str) -> bool {
    ACTIVE_OAUTH_STATE
        .get_or_init(|| Mutex::new(None))
        .lock()
        .unwrap_or_else(|error| error.into_inner())
        .as_deref()
        == Some(state)
}

#[tauri::command]
pub async fn exchange_spotify_token(
    code: String,
    code_verifier: String,
    client_id: String,
    redirect_uri: String,
    state: String,
) -> Result<TokenResponse, String> {
    if !active_oauth_state_matches(&state) {
        return Err("oauth_state_expired".into());
    }
    let client = token_client()?;
    let mut params = HashMap::new();
    params.insert("grant_type", "authorization_code");
    params.insert("code", code.as_str());
    params.insert("redirect_uri", redirect_uri.as_str());
    params.insert("client_id", client_id.as_str());
    params.insert("code_verifier", code_verifier.as_str());

    let resp = client
        .post("https://accounts.spotify.com/api/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("토큰 요청 실패: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Spotify token exchange failed ({})", resp.status()));
    }

    let token = resp
        .json::<SpotifyApiToken>()
        .await
        .map_err(|e| format!("응답 파싱 실패: {e}"))?;
    let active = ACTIVE_OAUTH_STATE.get_or_init(|| Mutex::new(None));
    let mut active = active.lock().unwrap_or_else(|error| error.into_inner());
    if active.as_deref() != Some(state.as_str()) {
        return Err("oauth_state_expired".into());
    }
    let refresh_token_handle = token
        .refresh_token
        .map(register_pending_refresh_token)
        .transpose()?;
    *active = None;
    Ok(TokenResponse {
        access_token: token.access_token,
        refresh_token_handle,
        expires_in: token.expires_in,
    })
}

#[tauri::command]
pub async fn refresh_spotify_token(
    client_id: String,
    app: AppHandle,
) -> Result<TokenResponse, String> {
    let refresh_token = load_refresh_token_value(&app)?.ok_or("no_refresh_token")?;
    let client = token_client()?;
    let mut params = HashMap::new();
    params.insert("grant_type", "refresh_token");
    params.insert("refresh_token", refresh_token.as_str());
    params.insert("client_id", client_id.as_str());

    let resp = client
        .post("https://accounts.spotify.com/api/token")
        .form(&params)
        .send()
        .await
        .map_err(|e| format!("토큰 갱신 요청 실패: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        if response_is_invalid_grant(resp).await {
            return Err("invalid_grant".into());
        }
        return Err(format!("Spotify token refresh failed ({status})"));
    }

    let token = resp
        .json::<SpotifyApiToken>()
        .await
        .map_err(|e| format!("응답 파싱 실패: {e}"))?;
    if let Some(rotated) = token.refresh_token.as_deref() {
        save_refresh_token_value(&app, rotated)?;
    }
    Ok(TokenResponse {
        access_token: token.access_token,
        refresh_token_handle: None,
        expires_in: token.expires_in,
    })
}

// 평문 파일 저장 (OS 키체인 사용 불가 시 폴백). unix는 0600, windows는 icacls로
// 현재 사용자 전용 ACL(상속 제거 후 재부여)을 건다.
fn save_token_file(app: &AppHandle, token: &str) -> Result<(), String> {
    let path = token_path(app)?;
    write_restricted_token_file(&path, token)
}

fn write_restricted_token_file(path: &Path, token: &str) -> Result<(), String> {
    write_restricted_token_file_with(path, token, restrict_token_file)
}

fn write_restricted_token_file_with(
    path: &Path,
    token: &str,
    restrict: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    let parent = path.parent().ok_or("토큰 경로에 부모 디렉터리가 없습니다")?;
    let mut temp = tempfile::NamedTempFile::new_in(parent)
        .map_err(|e| format!("토큰 임시 파일 생성 실패: {e}"))?;

    restrict(temp.path())?;

    // Do not place secret bytes in the staging file until its access policy is set.
    temp.write_all(token.as_bytes())
        .map_err(|e| format!("토큰 저장 실패: {e}"))?;
    temp.as_file().sync_all().map_err(|e| format!("토큰 저장 실패: {e}"))?;

    temp.persist(path).map_err(|e| format!("토큰 파일 확정 실패: {}", e.error))?;
    Ok(())
}

fn restrict_token_file(path: &Path) -> Result<(), String> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        std::fs::set_permissions(path, std::fs::Permissions::from_mode(0o600))
            .map_err(|e| format!("토큰 파일 권한 설정 실패: {e}"))?;
    }
    #[cfg(windows)]
    {
        let path_str = path.to_str().ok_or("토큰 경로를 Windows 형식으로 변환할 수 없습니다")?;
        restrict_token_file_with_grant(path_str, current_windows_acl_grant_user())?;
    }

    Ok(())
}

#[cfg(windows)]
fn restrict_token_file_with_grant(path_str: &str, grant_user: Result<String, String>) -> Result<(), String> {
    let grant_user = grant_user?;
    let mut command = std::process::Command::new("icacls");
    command.args([path_str, "/inheritance:r", "/grant:r", grant_user.as_str()]);
    if grant_user != "*S-1-5-18:F" {
        command.arg("*S-1-5-18:F");
    }
    let output = command.output()
        .map_err(|e| format!("토큰 파일 ACL 도구 실행 실패: {e}"))?;
    if !output.status.success() {
        return Err(format!("토큰 파일 ACL 설정 실패: {}", String::from_utf8_lossy(&output.stderr).trim()));
    }
    Ok(())
}

#[cfg(windows)]
fn current_windows_acl_grant_user() -> Result<String, String> {
    use std::ffi::c_void;
    use std::ptr::null_mut;

    type Handle = *mut c_void;
    #[repr(C)]
    struct SidAndAttributes { sid: *mut c_void, attributes: u32 }
    #[link(name = "advapi32")]
    unsafe extern "system" {
        fn OpenProcessToken(process: Handle, access: u32, token: *mut Handle) -> i32;
        fn GetTokenInformation(token: Handle, class: u32, information: *mut c_void, length: u32, returned: *mut u32) -> i32;
        fn ConvertSidToStringSidW(sid: *const c_void, text: *mut *mut u16) -> i32;
    }
    #[link(name = "kernel32")]
    unsafe extern "system" {
        fn GetCurrentProcess() -> Handle;
        fn CloseHandle(handle: Handle) -> i32;
        fn LocalFree(memory: *mut c_void) -> *mut c_void;
    }
    struct Token(Handle);
    impl Drop for Token { fn drop(&mut self) { unsafe { CloseHandle(self.0); } } }
    struct LocalString(*mut u16);
    impl Drop for LocalString { fn drop(&mut self) { unsafe { LocalFree(self.0.cast()); } } }

    unsafe {
        let mut handle = null_mut();
        if OpenProcessToken(GetCurrentProcess(), 0x0008, &mut handle) == 0 {
            return Err(format!("Windows token open failed: {}", std::io::Error::last_os_error()));
        }
        let token = Token(handle);
        let mut needed = 0u32;
        GetTokenInformation(token.0, 1, null_mut(), 0, &mut needed);
        if needed == 0 {
            return Err(format!("Windows token user query failed: {}", std::io::Error::last_os_error()));
        }
        let mut buffer = vec![0usize; (needed as usize).div_ceil(std::mem::size_of::<usize>())];
        if GetTokenInformation(token.0, 1, buffer.as_mut_ptr().cast(), needed, &mut needed) == 0 {
            return Err(format!("Windows token user query failed: {}", std::io::Error::last_os_error()));
        }
        let user = &*(buffer.as_ptr().cast::<SidAndAttributes>());
        if user.sid == null_mut() { return Err("Windows token user SID is null".into()); }
        let mut text = null_mut();
        if ConvertSidToStringSidW(user.sid, &mut text) == 0 {
            return Err(format!("Windows SID conversion failed: {}", std::io::Error::last_os_error()));
        }
        let text = LocalString(text);
        let mut length = 0usize;
        while *text.0.add(length) != 0 { length += 1; }
        let sid = String::from_utf16(std::slice::from_raw_parts(text.0, length))
            .map_err(|error| format!("Windows SID conversion failed: {error}"))?;
        Ok(format!("*{sid}:F"))
    }
}

fn save_refresh_token_value(app: &AppHandle, token: &str) -> Result<(), String> {
    // 1순위: OS 키체인(암호화 저장). 성공 후 기존 평문 파일 제거도 확인한다.
    let entry = match keyring_entry() {
        Ok(entry) => Some(entry),
        Err(keyring::Error::NoEntry) => None,
        Err(error) => return Err(format!("Spotify keyring is unavailable for save: {error}")),
    };
    if let Some(entry) = entry {
        entry
            .set_password(token)
            .map_err(|e| format!("Spotify keyring save failed: {e}"))?;
        let path = token_path(app)?;
        match std::fs::remove_file(path) {
            Ok(()) => {}
            Err(error) if error.kind() == std::io::ErrorKind::NotFound => {}
            Err(error) => return Err(format!("Legacy Spotify token cleanup failed: {error}")),
        }
        return Ok(());
    }
    // 폴백: 0600 평문 파일
    save_token_file(app, token)
}

fn load_refresh_token_value(app: &AppHandle) -> Result<Option<String>, String> {
    let keyring_result = match keyring_entry() {
        Ok(entry) => match entry.get_password() {
            Ok(token) => Ok(Some(token)),
            Err(keyring::Error::NoEntry) => Ok(None),
            Err(error) => Err(format!("Spotify keyring read failed: {error}")),
        },
        Err(error) => Err(format!("Spotify keyring unavailable: {error}")),
    };
    resolve_refresh_token_sources(keyring_result, || {
        let path = token_path(app)?;
        read_legacy_token_file(&path).map_err(|error| format!("Legacy Spotify token read failed: {error}"))
    })
}

fn resolve_refresh_token_sources(
    keyring_result: Result<Option<String>, String>,
    read_legacy: impl FnOnce() -> Result<Option<String>, String>,
) -> Result<Option<String>, String> {
    match keyring_result {
        Ok(Some(token)) if !token.trim().is_empty() => Ok(Some(token.trim().to_string())),
        Ok(_) => read_legacy().map(normalize_refresh_token),
        Err(keyring_error) => match read_legacy() {
            Ok(token) => match normalize_refresh_token(token) {
                Some(token) => Ok(Some(token)),
                None => Err(keyring_error),
            },
            Err(legacy_error) => Err(format!("{keyring_error}; {legacy_error}")),
        },
    }
}

fn normalize_refresh_token(token: Option<String>) -> Option<String> {
    token.and_then(|value| {
        let trimmed = value.trim().to_string();
        (!trimmed.is_empty()).then_some(trimmed)
    })
}

fn legacy_token_metadata_is_acceptable(
    is_regular_file: bool,
    file_len: u64,
    is_reparse_point: bool,
) -> bool {
    is_regular_file && file_len <= MAX_LEGACY_TOKEN_BYTES && !is_reparse_point
}

#[cfg(windows)]
fn metadata_is_reparse_point(metadata: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    use windows::Win32::Storage::FileSystem::FILE_ATTRIBUTE_REPARSE_POINT;

    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT.0 != 0
}

#[cfg(not(windows))]
fn metadata_is_reparse_point(_: &std::fs::Metadata) -> bool {
    false
}

fn read_legacy_token_file(path: &Path) -> Result<Option<String>, String> {
    let entry = match std::fs::symlink_metadata(path) {
        Ok(metadata) => metadata,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error.to_string()),
    };
    if !legacy_token_metadata_is_acceptable(
        entry.file_type().is_file(),
        entry.len(),
        metadata_is_reparse_point(&entry),
    ) {
        return Err("Legacy Spotify token must be a bounded regular file".into());
    }

    let mut options = std::fs::OpenOptions::new();
    options.read(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        options.custom_flags(libc::O_NOFOLLOW | libc::O_CLOEXEC);
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::OpenOptionsExt;
        use windows::Win32::Storage::FileSystem::FILE_FLAG_OPEN_REPARSE_POINT;
        options.custom_flags(FILE_FLAG_OPEN_REPARSE_POINT.0);
    }
    let file = options.open(path).map_err(|error| error.to_string())?;
    let metadata = file.metadata().map_err(|error| error.to_string())?;
    if !legacy_token_metadata_is_acceptable(
        metadata.file_type().is_file(),
        metadata.len(),
        metadata_is_reparse_point(&metadata),
    ) {
        return Err("Legacy Spotify token must be a bounded regular file".into());
    }

    let mut bytes = Vec::with_capacity(metadata.len() as usize);
    file.take(MAX_LEGACY_TOKEN_BYTES + 1)
        .read_to_end(&mut bytes)
        .map_err(|error| error.to_string())?;
    if bytes.len() as u64 > MAX_LEGACY_TOKEN_BYTES {
        return Err("Legacy Spotify token exceeds the size limit".into());
    }
    String::from_utf8(bytes)
        .map(Some)
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn has_refresh_token(app: AppHandle) -> Result<bool, String> {
    load_refresh_token_value(&app).map(|token| token.is_some())
}

#[tauri::command]
pub fn persist_pending_refresh_token(handle: String, app: AppHandle) -> Result<(), String> {
    let pending = PENDING_REFRESH_TOKENS.get_or_init(|| Mutex::new(HashMap::new()));
    let mut pending = pending.lock().unwrap_or_else(|error| error.into_inner());
    let now = std::time::Instant::now();
    pending.retain(|_, (_, expires_at)| *expires_at > now);
    let Some((token, _)) = pending.get(&handle) else {
        return Err("Pending Spotify credential is missing or expired".into());
    };
    save_refresh_token_value(&app, token)?;
    pending.remove(&handle);
    Ok(())
}

/// Replace any pending login with a bounded listener authenticated by its random state.
#[tauri::command]
pub async fn start_oauth_listener(app: AppHandle, state: String) -> Result<(), String> {
    clear_pending_refresh_tokens();
    set_active_oauth_state(state.clone());
    let result = OAUTH_SERVER
        .start("127.0.0.1:8888", state, move |url| {
            let _ = app.emit("spotify-callback", url);
        })
        .await;
    if let Err(error) = result {
        clear_pending_refresh_tokens();
        return Err(format!("OAuth listener failed: {error}"));
    }
    Ok(())
}

#[tauri::command]
pub async fn cancel_oauth_listener() {
    OAUTH_SERVER.cancel().await;
    clear_pending_refresh_tokens();
}

fn clear_pending_refresh_tokens() {
    if let Some(active) = ACTIVE_OAUTH_STATE.get() {
        *active.lock().unwrap_or_else(|error| error.into_inner()) = None;
    }
    if let Some(pending) = PENDING_REFRESH_TOKENS.get() {
        pending
            .lock()
            .unwrap_or_else(|error| error.into_inner())
            .clear();
    }
}

#[tauri::command]
pub fn clear_refresh_token(app: AppHandle) -> Result<(), String> {
    clear_pending_refresh_tokens();
    // 키체인 + 레거시 파일 모두 제거
    let keyring_result = match keyring_entry() {
        Ok(entry) => match entry.delete_credential() {
            Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
            Err(error) => Err(format!("Spotify keyring cleanup failed: {error}")),
        },
        Err(keyring::Error::NoEntry) => Ok(()),
        Err(error) => Err(format!(
            "Spotify keyring is unavailable for cleanup: {error}"
        )),
    };
    let file_result = token_path(&app).and_then(|path| match std::fs::remove_file(path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("Legacy Spotify token cleanup failed: {error}")),
    });

    match (keyring_result, file_result) {
        (Ok(()), Ok(())) => Ok(()),
        (Err(keyring_error), Ok(())) => Err(keyring_error),
        (Ok(()), Err(file_error)) => Err(file_error),
        (Err(keyring_error), Err(file_error)) => Err(format!("{keyring_error}; {file_error}")),
    }
}

#[cfg(test)]
mod token_file_tests {
    use super::{
        active_oauth_state_matches, clear_pending_refresh_tokens,
        legacy_token_metadata_is_acceptable, read_legacy_token_file,
        register_pending_refresh_token, resolve_refresh_token_sources, set_active_oauth_state,
        write_restricted_token_file, write_restricted_token_file_with, TokenResponse, MAX_LEGACY_TOKEN_BYTES,
    };

    #[test]
    fn legacy_refresh_token_reader_accepts_only_bounded_regular_files() {
        let dir = tempfile::tempdir().unwrap();
        let valid = dir.path().join("valid-token");
        std::fs::write(&valid, "legacy-refresh-token\n").unwrap();
        assert_eq!(read_legacy_token_file(&valid).unwrap().as_deref(), Some("legacy-refresh-token\n"));

        let oversized = dir.path().join("oversized-token");
        std::fs::write(&oversized, vec![b'x'; MAX_LEGACY_TOKEN_BYTES as usize + 1]).unwrap();
        assert!(read_legacy_token_file(&oversized).is_err());

        let directory = dir.path().join("directory-token");
        std::fs::create_dir(&directory).unwrap();
        assert!(read_legacy_token_file(&directory).is_err());
    }

    #[test]
    fn legacy_refresh_token_reader_rejects_reparse_points_even_if_the_target_is_regular() {
        assert!(!legacy_token_metadata_is_acceptable(true, 16, true));
    }

    #[cfg(unix)]
    #[test]
    fn legacy_refresh_token_reader_rejects_symlinks() {
        use std::os::unix::fs::symlink;
        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("target");
        let link = dir.path().join("token-link");
        std::fs::write(&target, "legacy-refresh-token").unwrap();
        symlink(&target, &link).unwrap();
        assert!(read_legacy_token_file(&link).is_err());
    }

    #[cfg(windows)]
    #[test]
    fn legacy_refresh_token_reader_rejects_file_reparse_points() {
        use std::os::windows::fs::symlink_file;

        let dir = tempfile::tempdir().unwrap();
        let target = dir.path().join("target-token");
        let link = dir.path().join("token-link");
        std::fs::write(&target, "legacy-refresh-token").unwrap();
        if let Err(error) = symlink_file(&target, &link) {
            if error.raw_os_error() == Some(1314) {
                eprintln!("SKIPPED: creating a Windows file symlink requires privilege (error 1314); run this test with symlink privileges to verify the integration path");
                return;
            }
            panic!("failed to create test symlink: {error}");
        }

        assert!(read_legacy_token_file(&link).is_err());
    }

    #[test]
    fn missing_legacy_token_does_not_mask_keyring_failure() {
        let result = resolve_refresh_token_sources(
            Err("Spotify keyring unavailable".into()),
            || Ok(None),
        );
        assert_eq!(result.unwrap_err(), "Spotify keyring unavailable");
    }

    #[test]
    fn legacy_token_remains_a_fallback_when_keyring_is_unavailable() {
        let result = resolve_refresh_token_sources(
            Err("Spotify keyring unavailable".into()),
            || Ok(Some(" legacy-token\n".into())),
        );
        assert_eq!(result.unwrap().as_deref(), Some("legacy-token"));
    }

    #[test]
    fn absent_keyring_and_legacy_credentials_remains_signed_out() {
        let result = resolve_refresh_token_sources(Ok(None), || Ok(None));
        assert_eq!(result.unwrap(), None);
    }

    #[test]
    fn keyring_token_takes_precedence_without_reading_legacy_file() {
        let result = resolve_refresh_token_sources(Ok(Some(" keyring-token ".into())), || {
            panic!("legacy token must not be read when the keyring has a token")
        });
        assert_eq!(result.unwrap().as_deref(), Some("keyring-token"));
    }

    #[test]
    fn superseded_oauth_state_cannot_authorize_token_exchange() {
        clear_pending_refresh_tokens();
        set_active_oauth_state("current-state".into());

        assert!(active_oauth_state_matches("current-state"));
        assert!(!active_oauth_state_matches("previous-state"));
        let first = register_pending_refresh_token("secret-refresh-token".into()).unwrap();
        let second = register_pending_refresh_token("another-refresh-token".into()).unwrap();
        assert_eq!(first.len(), 43);
        assert_ne!(first, second);
        assert!(!first.contains("secret-refresh-token"));
        clear_pending_refresh_tokens();
        assert!(!active_oauth_state_matches("current-state"));
    }

    #[test]
    fn renderer_token_response_never_serializes_a_refresh_token() {
        let response = TokenResponse {
            access_token: "short-lived-access".into(),
            refresh_token_handle: None,
            expires_in: 3600,
        };

        let serialized = serde_json::to_value(response).unwrap();
        assert_eq!(
            serialized,
            serde_json::json!({
                "accessToken": "short-lived-access",
                "expiresIn": 3600,
            })
        );
    }

    #[cfg(unix)]
    #[test]
    fn refresh_token_file_is_created_with_owner_only_permissions() {
        use std::os::unix::fs::PermissionsExt;
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");

        write_restricted_token_file(&path, "secret-token").unwrap();

        assert_eq!(std::fs::metadata(path).unwrap().permissions().mode() & 0o777, 0o600);
    }

    #[cfg(windows)]
    #[test]
    fn refresh_token_file_uses_the_current_sam_identity_for_its_acl() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");

        write_restricted_token_file(&path, "synthetic-token").unwrap();

        assert_eq!(std::fs::read_to_string(path).unwrap(), "synthetic-token");
    }

    #[cfg(windows)]
    #[test]
    fn restricted_token_file_has_only_expected_account_and_privileged_access() {
        use super::current_windows_acl_grant_user;
        use std::os::windows::ffi::OsStrExt;
        use windows::core::{PCWSTR, PWSTR};
        use windows::Win32::Foundation::{HLOCAL, LocalFree, WIN32_ERROR};
        use windows::Win32::Security::Authorization::{
            ConvertSecurityDescriptorToStringSecurityDescriptorW, GetNamedSecurityInfoW,
            SE_FILE_OBJECT, SDDL_REVISION_1,
        };
        use windows::Win32::Security::{DACL_SECURITY_INFORMATION, PSECURITY_DESCRIPTOR};

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");
        write_restricted_token_file(&path, "synthetic-token").unwrap();
        let wide_path = path
            .as_os_str()
            .encode_wide()
            .chain(Some(0))
            .collect::<Vec<_>>();
        let mut descriptor = PSECURITY_DESCRIPTOR(std::ptr::null_mut());
        let result = unsafe {
            GetNamedSecurityInfoW(
                PCWSTR(wide_path.as_ptr()),
                SE_FILE_OBJECT,
                DACL_SECURITY_INFORMATION,
                None,
                None,
                None,
                None,
                &mut descriptor as *mut PSECURITY_DESCRIPTOR,
            )
        };
        assert_eq!(result, WIN32_ERROR(0), "could not read token file security descriptor");
        assert!(!descriptor.0.is_null(), "security descriptor was null");

        let mut security_descriptor = PWSTR::null();
        let conversion = unsafe {
            ConvertSecurityDescriptorToStringSecurityDescriptorW(
                descriptor,
                SDDL_REVISION_1,
                DACL_SECURITY_INFORMATION,
                &mut security_descriptor,
                None,
            )
        };
        assert!(
            conversion.is_ok(),
            "could not format token file security descriptor"
        );
        let sddl_result = unsafe { security_descriptor.to_string() };
        unsafe {
            LocalFree(Some(HLOCAL(security_descriptor.0.cast())));
            LocalFree(Some(HLOCAL(descriptor.0.cast())));
        }
        let sddl = sddl_result.unwrap();

        let current_sid = current_windows_acl_grant_user()
            .unwrap()
            .strip_prefix('*')
            .unwrap()
            .strip_suffix(":F")
            .unwrap()
            .to_owned();
        // SDDL canonicalizes the built-in local Administrator account as LA.
        // CI temp files may retain the privileged BUILTIN\Administrators ACE
        // alongside the process account and SYSTEM; ordinary users/groups are
        // still rejected by requiring this exact protected DACL.
        let current_sid = if current_sid.ends_with("-500") {
            "LA"
        } else {
            current_sid.as_str()
        };
        let expected = [
            format!("D:PAI(A;;FA;;;SY)(A;;FA;;;BA)(A;;FA;;;{current_sid})"),
            format!("D:PAI(A;;FA;;;SY)(A;;FA;;;{current_sid})(A;;FA;;;BA)"),
            format!("D:PAI(A;;FA;;;BA)(A;;FA;;;SY)(A;;FA;;;{current_sid})"),
            format!("D:PAI(A;;FA;;;BA)(A;;FA;;;{current_sid})(A;;FA;;;SY)"),
            format!("D:PAI(A;;FA;;;{current_sid})(A;;FA;;;SY)(A;;FA;;;BA)"),
            format!("D:PAI(A;;FA;;;{current_sid})(A;;FA;;;BA)(A;;FA;;;SY)"),
        ];
        assert!(
            expected.iter().any(|candidate| candidate == &sddl),
            "unexpected token file DACL for current SID {current_sid}: {sddl}"
        );
    }

    #[test]
    fn restriction_failure_preserves_existing_token_and_removes_empty_stage() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");
        std::fs::write(&path, "original-token").unwrap();
        let error = write_restricted_token_file_with(&path, "replacement-token", |stage| {
            assert_eq!(std::fs::metadata(stage).unwrap().len(), 0);
            Err("injected restriction failure".into())
        }).unwrap_err();
        assert_eq!(error, "injected restriction failure");
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original-token");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn publish_failure_preserves_destination_and_removes_stage() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");
        std::fs::create_dir(&path).unwrap();
        std::fs::write(path.join("original"), "original-token").unwrap();
        assert!(write_restricted_token_file(&path, "replacement-token").is_err());
        assert_eq!(std::fs::read_to_string(path.join("original")).unwrap(), "original-token");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(windows)]
    #[test]
    fn locked_destination_preserves_existing_token_and_removes_stage() {
        use std::os::windows::fs::OpenOptionsExt;
        use std::io::{Read, Seek, SeekFrom};

        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");
        std::fs::write(&path, "original-token").unwrap();
        let mut lock = std::fs::OpenOptions::new().read(true).write(true).share_mode(0).open(&path).unwrap();

        assert!(write_restricted_token_file(&path, "replacement-token").is_err());
        lock.seek(SeekFrom::Start(0)).unwrap();
        let mut contents = String::new();
        lock.read_to_string(&mut contents).unwrap();
        assert_eq!(contents, "original-token");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[cfg(windows)]
    #[test]
    fn sid_lookup_and_icacls_failures_preserve_existing_token_and_remove_stage() {
        let dir = tempfile::tempdir().unwrap();
        let path = dir.path().join("token.dat");
        std::fs::write(&path, "original-token").unwrap();
        let lookup_error = write_restricted_token_file_with(&path, "replacement-token", |stage| {
            super::restrict_token_file_with_grant(stage.to_str().unwrap(), Err("injected SID lookup failure".into()))
        }).unwrap_err();
        assert!(lookup_error.contains("injected SID lookup failure"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original-token");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);

        let acl_error = write_restricted_token_file_with(&path, "replacement-token", |stage| {
            super::restrict_token_file_with_grant(stage.to_str().unwrap(), Ok("not-a-valid-sid:F".into()))
        }).unwrap_err();
        assert!(acl_error.contains("ACL"));
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "original-token");
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 1);
    }

    #[test]
    fn refresh_error_recognizes_only_a_bounded_invalid_grant_body() {
        use super::{is_invalid_grant_error_body, MAX_OAUTH_ERROR_BODY_BYTES};

        assert!(is_invalid_grant_error_body(br#"{"error":"invalid_grant"}"#));
        assert!(!is_invalid_grant_error_body(br#"{"error":"invalid_client"}"#));
        assert!(!is_invalid_grant_error_body(b"invalid_grant"));
        assert!(!is_invalid_grant_error_body(&vec![b'x'; MAX_OAUTH_ERROR_BODY_BYTES + 1]));
    }
}
