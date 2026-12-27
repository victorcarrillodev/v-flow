use std::fs;
use std::io::{BufReader, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

pub const DEFAULT_HOST: &str = "127.0.0.1";
pub const DEFAULT_PORT: u16 = 47890;

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct DaemonConnection {
    pub base_url: String,
    pub token: String,
}

#[derive(Default)]
pub struct DaemonProcessGuard {
    pub child: Mutex<Option<Child>>,
}

impl DaemonProcessGuard {
    pub fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

impl Drop for DaemonProcessGuard {
    fn drop(&mut self) {
        self.shutdown();
    }
}

pub fn resolve_config_dir() -> Result<PathBuf, String> {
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
        .or_else(|_| std::env::var("USERPROFILE"))
        .map_err(|_| "unable to resolve HOME/USERPROFILE for V-Flow config directory".to_string())?;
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

pub fn parse_daemon_addr_from_yaml(content: &str) -> (String, u16) {
    let mut host = DEFAULT_HOST.to_string();
    let mut port = DEFAULT_PORT;

    for line in content.lines() {
        // Only match top-level keys; ignore indented nested sections.
        if line.starts_with(' ') || line.starts_with('\t') {
            continue;
        }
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

pub fn parse_host_port_from_url(base_url: &str) -> Result<(String, u16), String> {
    let without_scheme = base_url
        .strip_prefix("http://")
        .ok_or_else(|| format!("unsupported daemon URL scheme: {base_url}"))?;
    if without_scheme.contains('?') || without_scheme.contains('#') {
        return Err(format!("unexpected query or fragment in daemon URL: {base_url}"));
    }
    let (authority, path) = match without_scheme.split_once('/') {
        Some((a, p)) => (a, p),
        None => (without_scheme, ""),
    };
    if !path.is_empty() {
        return Err(format!("unexpected path in daemon URL: {base_url}"));
    }
    if authority.is_empty() || authority.contains('@') {
        return Err(format!("invalid authority or userinfo in daemon URL: {base_url}"));
    }

    let (host, port) = if let Some(rest) = authority.strip_prefix('[') {
        let (h, port_part) = rest
            .split_once(']')
            .ok_or_else(|| format!("invalid IPv6 daemon URL: {base_url}"))?;
        let p = if port_part.is_empty() {
            DEFAULT_PORT
        } else if let Some(raw_port) = port_part.strip_prefix(':') {
            parse_valid_port(raw_port, base_url)?
        } else {
            return Err(format!("invalid IPv6 port in daemon URL: {base_url}"));
        };
        (h.to_string(), p)
    } else if let Some((h, port_str)) = authority.rsplit_once(':') {
        let p = parse_valid_port(port_str, base_url)?;
        (h.to_string(), p)
    } else {
        (authority.to_string(), DEFAULT_PORT)
    };

    if !is_loopback_host(&host) {
        return Err(format!("refusing non-loopback daemon host: {host}"));
    }
    Ok((host, port))
}

fn parse_valid_port(raw: &str, base_url: &str) -> Result<u16, String> {
    let port = raw
        .parse::<u16>()
        .map_err(|_| format!("invalid port in daemon URL: {base_url}"))?;
    if port == 0 {
        return Err(format!("port 0 is not allowed in daemon URL: {base_url}"));
    }
    Ok(port)
}

fn format_base_url(host: &str, port: u16) -> String {
    if host == "::1" {
        format!("http://[::1]:{port}")
    } else {
        format!("http://{host}:{port}")
    }
}

pub fn resolve_daemon_base_url(
    config_dir: &Path,
    env_override: Option<&str>,
) -> Result<String, String> {
    if let Some(raw_override) = env_override {
        let trimmed = raw_override.trim().trim_end_matches('/');
        if !trimmed.is_empty() {
            let (host, port) = parse_host_port_from_url(trimmed)?;
            return Ok(format_base_url(&host, port));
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

    Ok(format_base_url(&host, port))
}

pub fn format_http_host_header(host: &str, port: u16) -> String {
    if host.contains(':') {
        format!("[{host}]:{port}")
    } else {
        format!("{host}:{port}")
    }
}

pub fn check_daemon_health(base_url: &str) -> bool {
    let Ok((host, port)) = parse_host_port_from_url(base_url) else {
        return false;
    };
    let Ok(addrs) = (host.as_str(), port).to_socket_addrs() else {
        return false;
    };
    let host_hdr = format_http_host_header(&host, port);
    let req = format!(
        "GET /api/v1/health HTTP/1.1\r\nHost: {host_hdr}\r\nConnection: close\r\n\r\n"
    );

    for addr in addrs {
        let Ok(mut stream) = TcpStream::connect_timeout(&addr, Duration::from_millis(300)) else {
            continue;
        };
        let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
        let _ = stream.set_write_timeout(Some(Duration::from_millis(300)));
        if stream.write_all(req.as_bytes()).is_err() {
            continue;
        }
        let mut buf = [0u8; 256];
        if let Ok(n) = stream.read(&mut buf) {
            if n > 0 {
                let head = String::from_utf8_lossy(&buf[..n]);
                if head.starts_with("HTTP/1.1 200") || head.starts_with("HTTP/1.0 200") {
                    return true;
                }
            }
        }
    }
    false
}

pub fn resolve_vflow_binary(env_override: Option<&str>) -> Option<PathBuf> {
    let bin_name = format!("vflow{}", std::env::consts::EXE_SUFFIX);
    if let Some(raw) = env_override {
        let p = PathBuf::from(raw.trim());
        if p.is_file() {
            return Some(p);
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let sibling = dir.join(&bin_name);
            if sibling.is_file() {
                return Some(sibling);
            }
        }
    }
    #[cfg(debug_assertions)]
    {
        let manifest_bin = Path::new(env!("CARGO_MANIFEST_DIR"))
            .join("..")
            .join("..")
            .join("..")
            .join("bin")
            .join(&bin_name);
        if manifest_bin.is_file() {
            return Some(manifest_bin);
        }
    }
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let candidate = dir.join(&bin_name);
            if candidate.is_file() {
                return Some(candidate);
            }
        }
    }
    None
}

pub fn load_daemon_connection(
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

pub fn ensure_daemon_running_and_connect(
    guard: &DaemonProcessGuard,
    config_dir: &Path,
    env_override: Option<&str>,
    vflow_bin_override: Option<&str>,
) -> Result<DaemonConnection, String> {
    let mut child_slot = guard
        .child
        .lock()
        .map_err(|_| "daemon process lock poisoned".to_string())?;

    // Reap any previously spawned child if it already exited.
    if let Some(existing) = child_slot.as_mut() {
        if let Ok(Some(_)) = existing.try_wait() {
            *child_slot = None;
        }
    }

    let base_url = resolve_daemon_base_url(config_dir, env_override)?;
    if check_daemon_health(&base_url) {
        return load_daemon_connection(config_dir, env_override);
    }

    if let Some(mut stale) = child_slot.take() {
        let _ = stale.kill();
        let _ = stale.wait();
    }

    let bin = resolve_vflow_binary(vflow_bin_override).ok_or_else(|| {
        "vflow daemon is not running and vflow binary could not be located".to_string()
    })?;
    let (host, port) = parse_host_port_from_url(&base_url)?;

    let mut cmd = Command::new(&bin);
    cmd.args(["daemon", "--host", &host, "--port", &port.to_string()])
        .env("VFLOW_CONFIG_DIR", config_dir)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x0800_0000);
    }
    let mut child = cmd
        .spawn()
        .map_err(|err| format!("failed to spawn {}: {err}", bin.display()))?;

    let stderr_buf = Arc::new(Mutex::new(String::new()));
    if let Some(stderr) = child.stderr.take() {
        let cap_buf = Arc::clone(&stderr_buf);
        std::thread::spawn(move || {
            let mut reader = BufReader::new(stderr);
            let mut chunk = [0_u8; 4096];
            let mut captured = 0_usize;
            while let Ok(n) = reader.read(&mut chunk) {
                if n == 0 {
                    break;
                }
                if captured < 16_384 {
                    if let Ok(mut buf) = cap_buf.lock() {
                        let take = n.min(16_384 - captured);
                        buf.push_str(&String::from_utf8_lossy(&chunk[..take]));
                        captured += take;
                    }
                }
            }
        });
    }

    let deadline = Instant::now() + Duration::from_secs(8);
    while Instant::now() < deadline {
        if let Ok(Some(status)) = child.try_wait() {
            std::thread::sleep(Duration::from_millis(30));
            let err_msg = stderr_buf.lock().map(|b| b.clone()).unwrap_or_default();
            return Err(format!(
                "vflow daemon exited early ({status}): {}",
                err_msg.trim()
            ));
        }
        if check_daemon_health(&base_url) {
            if let Ok(conn) = load_daemon_connection(config_dir, env_override) {
                *child_slot = Some(child);
                return Ok(conn);
            }
        }
        std::thread::sleep(Duration::from_millis(150));
    }

    let _ = child.kill();
    let _ = child.wait();
    Err(format!("timed out waiting for vflow daemon health at {base_url}"))
}

#[cfg(test)]
#[path = "daemon_tests.rs"]
mod tests;
