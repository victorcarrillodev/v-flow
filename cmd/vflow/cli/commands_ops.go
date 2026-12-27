package cli

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"os/signal"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/spf13/cobra"

	"github.com/victorcarrillodev/v-flow/internal/config"
	"github.com/victorcarrillodev/v-flow/internal/tui"
)

func newExecutionCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "execution", Short: "Inspect and control executions"}
	list := &cobra.Command{
		Use:   "list",
		Short: "List executions",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/executions", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	cancel := &cobra.Command{
		Use:   "cancel [execution-id]",
		Short: "Cancel an execution",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/executions/"+url.PathEscape(args[0])+"/cancel", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	cmd.AddCommand(list, cancel)
	return cmd
}

func newApprovalCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "approval", Short: "Review and decide pending approval gates"}
	var status string
	list := &cobra.Command{
		Use:   "list",
		Short: "List approvals",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			path := "/api/v1/approvals"
			if status != "" {
				path += "?status=" + url.QueryEscape(status)
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, path, nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	list.Flags().StringVar(&status, "status", "", "Filter by status: pending|approved|rejected")

	makeDecide := func(use, short, decision string) *cobra.Command {
		var note, chosenOption string
		c := &cobra.Command{
			Use:   use + " [approval-id]",
			Short: short,
			Args:  cobra.ExactArgs(1),
			RunE: func(cmd *cobra.Command, args []string) error {
				cl, err := opts.client()
				if err != nil {
					return err
				}
				body := map[string]string{
					"decision": decision, "actor": "cli:local", "note": note,
				}
				if chosenOption != "" {
					body["chosen_option"] = chosenOption
				}
				var out map[string]any
				if err := cl.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/approvals/"+url.PathEscape(args[0])+"/decide", body, &out); err != nil {
					return err
				}
				return printResult(cmd, opts.JSON, out, "")
			},
		}
		c.Flags().StringVar(&note, "note", "", "Decision rationale")
		c.Flags().StringVar(&chosenOption, "option", "", "Optional resolution choice (e.g. retry, inspect_and_integrate, discard)")
		return c
	}

	cmd.AddCommand(
		list,
		makeDecide("approve", "Approve a pending gate", "approved"),
		makeDecide("reject", "Reject a pending gate", "rejected"),
	)
	return cmd
}

func newAuditCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "audit", Short: "Query the immutable audit log"}
	var limit int
	list := &cobra.Command{
		Use:   "list",
		Short: "List recent audit log entries",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, fmt.Sprintf("/api/v1/audit?limit=%d", limit), nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	list.Flags().IntVar(&limit, "limit", 50, "Maximum entries to return")
	cmd.AddCommand(list)
	return cmd
}

func newTUICommand(opts *GlobalOpts) *cobra.Command {
	return &cobra.Command{
		Use:   "tui",
		Short: "Launch the interactive terminal UI",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			return tui.Run(cmd.Context(), c)
		},
	}
}

func newWebCommand(opts *GlobalOpts) *cobra.Command {
	var listen string
	var staticDir string

	cmd := &cobra.Command{
		Use:   "web",
		Short: "Serve the local V-Flow web UI on 127.0.0.1",
		RunE: func(cmd *cobra.Command, _ []string) error {
			host, _, err := net.SplitHostPort(listen)
			if err != nil {
				return fmt.Errorf("invalid --listen address %q: %w", listen, err)
			}
			if host != "127.0.0.1" && host != "localhost" && host != "::1" {
				return fmt.Errorf("refusing to bind vflow web to non-loopback address %q", listen)
			}
			c, err := opts.client()
			if err != nil {
				return err
			}
			target, err := url.Parse(c.BaseURL)
			if err != nil {
				return err
			}
			proxy := httputil.NewSingleHostReverseProxy(target)
			dir, err := resolveWebDistDir(staticDir, cmd.Flags().Changed("dir"))
			if err != nil {
				return err
			}
			fs := http.FileServer(http.Dir(dir))
			tokenPath := ""
			if paths, pErr := config.ResolvePaths(); pErr == nil {
				tokenPath = paths.AuthTokenPath()
			}

			_, listenPort, _ := net.SplitHostPort(listen)
			isAllowedLoopbackHost := func(hostport string) bool {
				h := strings.TrimSpace(hostport)
				p := ""
				if parsedH, parsedP, splitErr := net.SplitHostPort(h); splitErr == nil {
					h, p = parsedH, parsedP
				}
				h = strings.ToLower(strings.Trim(h, "[]"))
				if h != "127.0.0.1" && h != "localhost" && h != "::1" {
					return false
				}
				return listenPort == "" || p == "" || p == listenPort
			}

			mux := http.NewServeMux()
			mux.HandleFunc("/api/", func(w http.ResponseWriter, r *http.Request) {
				if !isAllowedLoopbackHost(r.Host) {
					http.Error(w, "forbidden host", http.StatusForbidden)
					return
				}
				if origin := r.Header.Get("Origin"); origin != "" {
					u, oErr := url.Parse(origin)
					if oErr != nil || (u.Scheme != "http" && u.Scheme != "https") || !isAllowedLoopbackHost(u.Host) {
						http.Error(w, "forbidden origin", http.StatusForbidden)
						return
					}
				}
				if sfs := r.Header.Get("Sec-Fetch-Site"); sfs == "cross-site" {
					http.Error(w, "forbidden cross-site request", http.StatusForbidden)
					return
				}
				tok := c.Token
				if tok == "" && tokenPath != "" {
					if raw, rErr := os.ReadFile(filepath.Clean(tokenPath)); rErr == nil { //nolint:gosec // Trusted XDG token path.
						tok = strings.TrimSpace(string(raw))
					}
				}
				if r.Header.Get("Authorization") == "" && tok != "" {
					r.Header.Set("Authorization", "Bearer "+tok)
				}
				proxy.ServeHTTP(w, r)
			})
			mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
				clean := filepath.Clean(filepath.Join(dir, filepath.FromSlash(strings.TrimPrefix(r.URL.Path, "/"))))
				if strings.HasPrefix(clean, dir+string(os.PathSeparator)) {
					if info, err := os.Stat(clean); err == nil && !info.IsDir() { //nolint:gosec // Strictly bounded inside dir above.
						fs.ServeHTTP(w, r)
						return
					}
				}
				http.ServeFile(w, r, filepath.Join(dir, "index.html"))
			})

			srv := &http.Server{
				Addr:              listen,
				Handler:           mux,
				ReadHeaderTimeout: 10 * time.Second,
			}
			errCh := make(chan error, 1)
			go func() {
				if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
					errCh <- err
				}
				close(errCh)
			}()
			runCtx, stop := signal.NotifyContext(cmd.Context(), os.Interrupt, syscall.SIGTERM)
			defer stop()
			_, _ = fmt.Fprintf(cmd.OutOrStdout(), "V-Flow Web UI listening on http://%s (proxying %s)\n", listen, c.BaseURL)
			select {
			case <-runCtx.Done():
				shutCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				defer cancel()
				return srv.Shutdown(shutCtx)
			case sErr := <-errCh:
				return sErr
			}
		},
	}

	cmd.Flags().StringVar(&listen, "listen", "127.0.0.1:47891", "Loopback address for web UI")
	cmd.Flags().StringVar(&staticDir, "dir", "apps/web/dist", "Path to compiled web bundle")
	return cmd
}

func resolveWebDistDir(requested string, explicit bool) (string, error) {
	hasIndex := func(d string) bool {
		info, err := os.Stat(filepath.Join(d, "index.html")) //nolint:gosec // Explicitly checks --dir web bundle directory.
		return err == nil && !info.IsDir()
	}
	clean, absErr := filepath.Abs(requested)
	if absErr != nil {
		clean = filepath.Clean(requested)
	}
	if hasIndex(clean) {
		return clean, nil
	}
	if !explicit {
		if exe, err := os.Executable(); err == nil {
			exeDir := filepath.Dir(exe)
			for _, candidate := range []string{
				filepath.Join(exeDir, "apps", "web", "dist"),
				filepath.Join(exeDir, "..", "apps", "web", "dist"),
			} {
				c, cErr := filepath.Abs(candidate)
				if cErr != nil {
					c = filepath.Clean(candidate)
				}
				if hasIndex(c) {
					return c, nil
				}
			}
		}
	}
	return "", fmt.Errorf("web bundle not found in %q (missing index.html); run 'bun run web:build' first", clean)
}
