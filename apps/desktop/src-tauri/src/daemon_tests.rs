use super::*;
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
    fn reads_custom_loopback_addr_and_ignores_indented_yaml() {
        let dir = TempDir::new("custom-yaml");
        fs::write(
            dir.0.join("config.yaml"),
            "# comment\nhost: \"localhost\" # inline\nport: 49999\nnested:\n  host: 0.0.0.0\n  port: 12345\n",
        )
        .unwrap();
        fs::write(dir.0.join("auth.token"), "tok-123").unwrap();

        let conn = load_daemon_connection(&dir.0, None).expect("load connection");
        assert_eq!(conn.base_url, "http://localhost:49999");
        assert_eq!(conn.token, "tok-123");
    }

    #[test]
    fn env_override_accepts_loopback_and_rejects_userinfo_or_remote() {
        let dir = TempDir::new("env-override");
        fs::write(dir.0.join("auth.token"), "tok-456").unwrap();

        let ok = load_daemon_connection(&dir.0, Some("http://127.0.0.1:48123/"))
            .expect("loopback override allowed");
        assert_eq!(ok.base_url, "http://127.0.0.1:48123");

        let portless = load_daemon_connection(&dir.0, Some("http://127.0.0.1"))
            .expect("portless loopback normalized");
        assert_eq!(portless.base_url, "http://127.0.0.1:47890");

        assert!(load_daemon_connection(&dir.0, Some("http://evil.example.com:47890")).is_err());
        assert!(load_daemon_connection(&dir.0, Some("http://127.0.0.1.evil.com:47890")).is_err());
        assert!(load_daemon_connection(&dir.0, Some("http://127.0.0.1:pass@evil.example:47890")).is_err());
        assert!(load_daemon_connection(&dir.0, Some("http://[::1]:0")).is_err());
        assert!(load_daemon_connection(&dir.0, Some("http://[::1]:bad")).is_err());
    }

    #[test]
    fn formats_bracketed_ipv6_host_header() {
        assert_eq!(format_http_host_header("::1", 47890), "[::1]:47890");
        assert_eq!(format_http_host_header("127.0.0.1", 47890), "127.0.0.1:47890");
    }

    #[test]
    fn rejects_non_loopback_host_in_config_yaml() {
        let dir = TempDir::new("non-loopback");
        fs::write(dir.0.join("config.yaml"), "host: 0.0.0.0\nport: 47890\n").unwrap();
        fs::write(dir.0.join("auth.token"), "tok-789").unwrap();

        assert!(load_daemon_connection(&dir.0, None).is_err());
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

    #[test]
    fn fails_fast_when_spawned_daemon_exits_early() {
        let dir = TempDir::new("early-exit");
        fs::write(dir.0.join("auth.token"), "stale-token").unwrap();
        let script = dir.0.join("fake-vflow");
        fs::write(&script, "#!/bin/sh\necho 'boom' >&2\nexit 1\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&script, fs::Permissions::from_mode(0o700)).unwrap();
        }
        let guard = DaemonProcessGuard::default();
        let err = ensure_daemon_running_and_connect(
            &guard,
            &dir.0,
            Some("http://127.0.0.1:49876"),
            script.to_str(),
        )
        .expect_err("early exit must not fall back to stale token");
        assert!(err.contains("exited early"), "unexpected err: {err}");
    }
