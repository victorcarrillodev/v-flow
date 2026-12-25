// Minimal Tauri 2 desktop shell — zero business logic resides in Rust (Constitution P2).
use std::fs;
use std::io::{Read, Write};
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

const DEFAULT_HOST: &str = "127.0.0.1";
const DEFAULT_PORT: u16 = 47890;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
struct DaemonConnection {
    base_url: String,
    token: String,
}

fn resolve_config_dir() -> Result<PathBuf, String> {
    if let Ok(dir) = std::env::var("VFLOW_CONFIG_DIR") {
        if !dir.trim().is_empty() {
            return Ok(PathBuf::from(dir.trim()));
        }
    }
    if let Ok(xdg) = std::env::var("XDG_CONFIG_HOME") {
        if !xdg.trim().is_empty() {
            return Ok(PathBuf::from(xdg.trim()).join("vflow"));
        }
    }
    let home = std::env::var("HOME")
        .map_err(|_| "unable to resolve HOME for V-Flow config directory".to_string())?;
    Ok(PathBuf::from(home).join(".config").join("vflow"))
}

fn is_loopback_host(host: &str) -> bool {
    matches!(host, "127.0.0.1" | "localhost" | "::1")
}

fn strip_yaml_comment_and_quotes(raw: &str) -> String {
    let without_comment = raw.split('#').next().unwrap_or("").trim();
    without_comment
        .trim_matches('"')
        .trim_matches('\'')
        .trim()
        .to_string()
}

fn parse_daemon_addr_from_yaml(content: &str) -> (String, u16) {
    let mut host = DEFAULT_HOST.to_string();
    let mut port = DEFAULT_PORT;

    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if let Some(rest) = trimmed.strip_prefix("host:") {
            let parsed = strip_yaml_comment_and_quotes(rest);
            if !parsed.is_empty() {
                host = parsed;
            }
        } else if let Some(rest) = trimmed.strip_prefix("port:") {
            let parsed = strip_yaml_comment_and_quotes(rest);
            if let Ok(p) = parsed.parse::<u16>() {
                if p > 0 {
                    port = p;
                }
            }
        }
    }

    (host, port)
}

fn is_allowed_loopback_url(url: &str) -> bool {
    for prefix in ["http://127.0.0.1", "http://localhost", "http://[::1]"] {
        if let Some(rest) = url.strip_prefix(prefix) {
            if rest.is_empty() || rest.starts_with(':') || rest.starts_with('/') {
                return true;
            }
        }
    }
    false
}

fn resolve_daemon_base_url(config_dir: &Path, env_override: Option<&str>) -> Result<String, String> {
    if let Some(raw_override) = env_override {
        let trimmed = raw_override.trim().trim_end_matches('/');
        if !trimmed.is_empty() {
            if !is_allowed_loopback_url(trimmed) {
                return Err(format!(
                    "refusing non-loopback VFLOW_DAEMON_URL: {trimmed}"
                ));
            }
            return Ok(trimmed.to_string());
        }
    }

    let config_path = config_dir.join("config.yaml");
    let (host, port) = match fs::read_to_string(&config_path) {
        Ok(content) => parse_daemon_addr_from_yaml(&content),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
            (DEFAULT_HOST.to_string(), DEFAULT_PORT)
        }
        Err(err) => {
            return Err(format!(
                "failed to read {}: {err}",
                config_path.display()
            ));
        }
    };

    if !is_loopback_host(&host) {
        return Err(format!(
            "refusing non-loopback daemon host in config.yaml: {host}"
        ));
    }

    if host == "::1" {
        Ok(format!("http://[::1]:{port}"))
    } else {
        Ok(format!("http://{host}:{port}"))
    }
}

fn parse_host_port_from_url(base_url: &str) -> Result<(String, u16), String> {
    let without_scheme = base_url
        .strip_prefix("http://")
        .ok_or_else(|| format!("unsupported daemon URL scheme: {base_url}"))?;
    let authority = without_scheme.split('/').next().unwrap_or("");
    if let Some(rest) = authority.strip_prefix('[') {
        let (host, port_part) = rest
            .split_once(']')
            .ok_or_else(|| format!("invalid IPv6 daemon URL: {base_url}"))?;
        let port = port_part
            .strip_prefix(':')
            .and_then(|p| p.parse::<u16>().ok())
            .unwrap_or(DEFAULT_PORT);
        return Ok((host.to_string(), port));
    }
    if let Some((host, port_str)) = authority.rsplit_once(':') {
        let port = port_str
            .parse::<u16>()
            .map_err(|_| format!("invalid port in daemon URL: {base_url}"))?;
        return Ok((host.to_string(), port));
    }
    Ok((authority.to_string(), DEFAULT_PORT))
}

fn check_daemon_health(base_url: &str) -> bool {
    let Ok((host, port)) = parse_host_port_from_url(base_url) else {
        return false;
    };
    let lookup_host = if host == "localhost" { "127.0.0.1" } else { &host };
    let Ok(addrs) = (lookup_host, port).to_socket_addrs() else {
        return false;
    };
    let Some(addr): Option<SocketAddr> = addrs.into_iter().next() else {
        return false;
    };
    let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(300)) else {
        return false;
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(300)));
    let req = format!("GET /api/v1/health HTTP/1.1\r\nHost: {host}:{port}\r\nConnection: close\r\n\r\n");
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let mut buf = [0u8; 256];
    match stream.read(&mut buf) {
        Ok(n) if n > 0 => {
            let head = String::from_utf8_lossy(&buf[..n]);
            head.starts_with("HTTP/1.1 200") || head.starts_with("HTTP/1.0 200")
        }
        _ => false,
    }
}

fn resolve_vflow_binary(env_override: Option<&str>) -> Option<PathBuf> {
    if let Some(raw) = env_override {
        let p = PathBuf::from(raw.trim());
        if p.is_file() {
            return Some(p);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let sibling = dir.join("vflow");
            if sibling.is_file() {
                return Some(sibling);
            }
        }
    }
    let manifest_bin = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("..")
        .join("..")
        .join("..")
        .join("bin")
        .join("vflow");
    if manifest_bin.is_file() {
        return Some(manifest_bin);
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join("vflow");
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

fn load_daemon_connection(
    config_dir: &Path,
    env_override: Option<&str>,
) -> Result<DaemonConnection, String> {
    let base_url = resolve_daemon_base_url(config_dir, env_override)?;
    let token_path = config_dir.join("auth.token");
    let raw_token = fs::read_to_string(&token_path)
        .map_err(|err| format!("failed to read {}: {err}", token_path.display()))?;
    let token = raw_token.trim().to_string();
    if token.is_empty() {
        return Err(format!("auth token file {} is empty", token_path.display()));
    }
    Ok(DaemonConnection { base_url, token })
}

fn ensure_daemon_running_and_connect(
    config_dir: &Path,
    env_override: Option<&str>,
    vflow_bin_override: Option<&str>,
) -> Result<DaemonConnection, String> {
    let base_url = resolve_daemon_base_url(config_dir, env_override)?;
    if check_daemon_health(&base_url) {
        if let Ok(conn) = load_daemon_connection(config_dir, env_override) {
            return Ok(conn);
        }
    }

    let bin = resolve_vflow_binary(vflow_bin_override).ok_or_else(|| {
        "vflow daemon is not running and vflow binary could not be located".to_string()
    })?;
    let (host, port) = parse_host_port_from_url(&base_url)?;

    Command::new(&bin)
        .args(["daemon", "--host", &host, "--port", &port.to_string()])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|err| format!("failed to spawn {}: {err}", bin.display()))?;

    let deadline = Instant::now() + Duration::from_secs(8);
    while Instant::now() < deadline {
        if check_daemon_health(&base_url) {
            if let Ok(conn) = load_daemon_connection(config_dir, env_override) {
                return Ok(conn);
            }
        }
        std::thread::sleep(Duration::from_millis(150));
    }

    load_daemon_connection(config_dir, env_override)
}

#[tauri::command]
async fn get_daemon_connection() -> Result<DaemonConnection, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let config_dir = resolve_config_dir()?;
        let env_override = std::env::var("VFLOW_DAEMON_URL").ok();
        let bin_override = std::env::var("VFLOW_BIN").ok();
        ensure_daemon_running_and_connect(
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
        folder
            .map(|fp| {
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
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            get_daemon_connection,
            pick_project_folder
        ])
        .run(tauri::generate_context!())
        .expect("error while running V-Flow desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU64, Ordering};

    static COUNTER: AtomicU64 = AtomicU64::new(0);

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            let id = COUNTER.fetch_add(1, Ordering::Relaxed);
            let dir = std::env::temp_dir().join(format!(
                "vflow-tauri-test-{label}-{}-{id}",
                std::process::id()
            ));
            fs::create_dir_all(&dir).expect("create temp test dir");
            Self(dir)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn loads_default_url_and_token() {
        let dir = TempDir::new("default");
        fs::write(dir.0.join("auth.token"), "local-secret-token\n").unwrap();

        let conn = load_daemon_connection(&dir.0, None).expect("load connection");
        assert_eq!(conn.base_url, "http://127.0.0.1:47890");
        assert_eq!(conn.token, "local-secret-token");
    }

    #[test]
    fn reads_custom_loopback_addr_from_config_yaml() {
        let dir = TempDir::new("custom-yaml");
        fs::write(
            dir.0.join("config.yaml"),
            "# comment\nhost: \"localhost\" # inline\nport: 49999\n",
        )
        .unwrap();
        fs::write(dir.0.join("auth.token"), "tok-123").unwrap();

        let conn = load_daemon_connection(&dir.0, None).expect("load connection");
        assert_eq!(conn.base_url, "http://localhost:49999");
        assert_eq!(conn.token, "tok-123");
    }

    #[test]
    fn env_override_accepts_loopback_and_rejects_remote() {
        let dir = TempDir::new("env-override");
        fs::write(dir.0.join("auth.token"), "tok-456").unwrap();

        let ok = load_daemon_connection(&dir.0, Some("http://127.0.0.1:48123/"))
            .expect("loopback override allowed");
        assert_eq!(ok.base_url, "http://127.0.0.1:48123");

        let err = load_daemon_connection(&dir.0, Some("http://evil.example.com:47890"));
        assert!(err.is_err());

        let lookalike = load_daemon_connection(&dir.0, Some("http://127.0.0.1.evil.com:47890"));
        assert!(lookalike.is_err());
    }

    #[test]
    fn rejects_non_loopback_host_in_config_yaml() {
        let dir = TempDir::new("non-loopback");
        fs::write(dir.0.join("config.yaml"), "host: 0.0.0.0\nport: 47890\n").unwrap();
        fs::write(dir.0.join("auth.token"), "tok-789").unwrap();

        let err = load_daemon_connection(&dir.0, None);
        assert!(err.is_err());
    }

    #[test]
    fn errors_when_token_missing_or_empty() {
        let dir = TempDir::new("missing-token");
        assert!(load_daemon_connection(&dir.0, None).is_err());

        fs::write(dir.0.join("auth.token"), "   \n").unwrap();
        assert!(load_daemon_connection(&dir.0, None).is_err());
    }

    #[test]
    fn parses_host_and_port_for_ipv4_localhost_and_ipv6() {
        assert_eq!(
            parse_host_port_from_url("http://127.0.0.1:47890").unwrap(),
            ("127.0.0.1".to_string(), 47890)
        );
        assert_eq!(
            parse_host_port_from_url("http://localhost:49123").unwrap(),
            ("localhost".to_string(), 49123)
        );
        assert_eq!(
            parse_host_port_from_url("http://[::1]:47890").unwrap(),
            ("::1".to_string(), 47890)
        );
    }

    #[test]
    fn resolves_vflow_binary_from_override() {
        let dir = TempDir::new("bin-override");
        let fake_bin = dir.0.join("vflow");
        fs::write(&fake_bin, "#!/bin/sh\n").unwrap();
        let resolved = resolve_vflow_binary(fake_bin.to_str());
        assert_eq!(resolved, Some(fake_bin));
    }
}
