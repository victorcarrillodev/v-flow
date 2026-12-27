package e2e_test

import (
	"context"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"testing"
	"time"

	"github.com/coder/websocket"

	"github.com/victorcarrillodev/v-flow/internal/client"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

func pickFreePort(t *testing.T) int {
	t.Helper()
	var lc net.ListenConfig
	ln, err := lc.Listen(context.Background(), "tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen free port: %v", err)
	}
	defer func() { _ = ln.Close() }()
	return ln.Addr().(*net.TCPAddr).Port
}

func initGitRepo(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for _, c := range [][]string{
		{"git", "init", "-b", "main"},
		{"git", "config", "user.name", "E2E"},
		{"git", "config", "user.email", "e2e@local"},
	} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}
	_ = os.WriteFile(filepath.Join(dir, "go.mod"), []byte("module e2edemo\n"), 0o600)
	_ = os.WriteFile(filepath.Join(dir, "README.md"), []byte("# e2e\n"), 0o600)
	_ = os.MkdirAll(filepath.Join(dir, ".agents", "skills", "demo"), 0o700)
	_ = os.WriteFile(filepath.Join(dir, ".agents", "skills", "demo", "SKILL.md"), []byte("---\nname: demo\ndescription: demo skill\n---\n"), 0o600)
	for _, c := range [][]string{{"git", "add", "."}, {"git", "commit", "-m", "init"}} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}
	return dir
}

func waitHealthy(t *testing.T, addr string) {
	t.Helper()
	deadline := time.Now().Add(8 * time.Second)
	for time.Now().Before(deadline) {
		ctx, cancel := context.WithTimeout(context.Background(), 500*time.Millisecond)
		req, _ := http.NewRequestWithContext(ctx, http.MethodGet, "http://"+addr+"/api/v1/health", nil)
		resp, err := http.DefaultClient.Do(req)
		cancel()
		if err == nil {
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusOK {
				return
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatalf("daemon did not become healthy at %s", addr)
}

func waitExecStatus(t *testing.T, ctx context.Context, c *client.Client, execID string, want domain.ExecutionStatus) domain.Execution {
	t.Helper()
	deadline := time.Now().Add(10 * time.Second)
	var last domain.Execution
	for time.Now().Before(deadline) {
		if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/executions/"+execID, nil, &last); err == nil {
			if last.Status == want {
				return last
			}
		}
		time.Sleep(50 * time.Millisecond)
	}
	t.Fatalf("timed out waiting for execution %s to reach %s (last=%s err=%s)", execID, want, last.Status, last.ErrorMsg)
	return last
}

func TestMVP_FullOfflineE2EAndRealCrashRecovery(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	cfgDir := filepath.Join(tmp, "cfg")
	dataDir := filepath.Join(tmp, "data")
	binPath := filepath.Join(tmp, "vflow")
	repo := initGitRepo(t)

	// Build single Go binary.
	build := exec.CommandContext(ctx, "go", "build", "-o", binPath, "../../cmd/vflow")
	if out, err := build.CombinedOutput(); err != nil {
		t.Fatalf("build vflow: %v (%s)", err, out)
	}

	port := pickFreePort(t)
	addr := fmt.Sprintf("127.0.0.1:%d", port)
	env := append(os.Environ(), "VFLOW_CONFIG_DIR="+cfgDir, "VFLOW_DATA_DIR="+dataDir)

	startDaemon := func() *exec.Cmd {
		cmd := exec.CommandContext(ctx, binPath, "daemon", "--host", "127.0.0.1", "--port", fmt.Sprintf("%d", port))
		cmd.Env = env
		if err := cmd.Start(); err != nil {
			t.Fatalf("start daemon: %v", err)
		}
		t.Cleanup(func() {
			if cmd.Process != nil {
				_ = cmd.Process.Kill()
			}
			_ = cmd.Wait()
		})
		waitHealthy(t, addr)
		return cmd
	}

	daemon1 := startDaemon()
	tokenBytes, err := os.ReadFile(filepath.Join(cfgDir, "auth.token"))
	if err != nil {
		t.Fatalf("read auth.token: %v", err)
	}
	token := strings.TrimSpace(string(tokenBytes))
	c := &client.Client{BaseURL: "http://" + addr, Token: token}

	// AC-203: Directory listing works on loopback.
	var dirs map[string]any
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/fs/directories?path="+tmp, nil, &dirs); err != nil {
		t.Fatalf("list directories: %v", err)
	}

	// AC-01: Register project and inspect status + stack detection.
	var proj domain.Project
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/projects", map[string]string{
		"name": "e2e-repo", "repo_path": repo,
	}, &proj); err != nil {
		t.Fatalf("create project: %v", err)
	}
	var st map[string]any
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/projects/"+proj.ID+"/status", nil, &st); err != nil {
		t.Fatalf("project status: %v", err)
	}

	// AC-02: MockAdapter detected.
	var agents []domain.Agent
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/agents", nil, &agents); err != nil {
		t.Fatalf("list agents: %v", err)
	}
	foundMock := false
	for _, a := range agents {
		if a.ID == "mock" && a.Available && a.Healthy {
			foundMock = true
		}
	}
	if !foundMock {
		t.Fatalf("expected mock agent available & healthy, got %+v", agents)
	}

	// AC-09 / AC-08: Discovery scan quarantines skill; approving resolves quarantine approval.
	var scan map[string]any
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/discovery/scan", map[string]string{"project_id": proj.ID}, &scan); err != nil {
		t.Fatalf("discovery scan: %v", err)
	}
	var caps []domain.Capability
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/capabilities?project_id="+proj.ID, nil, &caps); err != nil || len(caps) == 0 {
		t.Fatalf("expected discovered capabilities, got %+v err=%v", caps, err)
	}
	if caps[0].TrustStatus != domain.TrustQuarantined {
		t.Fatalf("expected quarantined capability, got %s", caps[0].TrustStatus)
	}
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/capabilities/"+caps[0].ID+"/trust", map[string]string{
		"trust_status": "trusted", "actor": "e2e:user",
	}, nil); err != nil {
		t.Fatalf("trust capability: %v", err)
	}

	// AC-10 & AC-206: Create and run 10-node workflow WITHOUT auto_continue_test backdoor.
	wfYAML := `
schema_version: "1.0"
name: e2e-10-node
nodes:
  - id: n1
    type: trigger
  - id: n2
    type: capability_resolver
    config:
      capabilities: demo
  - id: n3
    type: task
    config:
      title: prepare
  - id: n4
    type: parallel_merge
  - id: n5
    type: agent
    config:
      agent_id: mock
      prompt: build feature
      write_files: '{"out.txt":"e2e ok\n"}'
  - id: n6
    type: condition
    config:
      expr: exists:last_agent_summary
  - id: n7
    type: verification
  - id: n8
    type: git_operation
    config:
      operation: capture_diff
  - id: n9
    type: approval
    config:
      reason: review e2e
  - id: n10
    type: end
edges:
  - source: n1
    target: n2
  - source: n2
    target: n3
  - source: n3
    target: n4
  - source: n4
    target: n5
  - source: n5
    target: n6
  - source: n6
    target: n7
  - source: n7
    target: n8
  - source: n8
    target: n9
  - source: n9
    target: n10
`
	var wf domain.Workflow
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/workflows", map[string]string{
		"project_id": proj.ID, "name": "e2e-10-node", "definition_yaml": wfYAML,
	}, &wf); err != nil {
		t.Fatalf("create workflow: %v", err)
	}

	// AC-204 / AC-11: Open WS, run workflow asynchronously (returns running/202), disconnect WS, confirm pause.
	wsCtx, wsCancel := context.WithTimeout(ctx, 2*time.Second)
	wsConn, wsResp, wsErr := websocket.Dial(wsCtx, c.EventsURL(0), nil)
	if wsResp != nil && wsResp.Body != nil {
		_ = wsResp.Body.Close()
	}
	if wsErr != nil {
		t.Fatalf("websocket dial failed: %v", wsErr)
	}
	var ex domain.Execution
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/workflows/"+wf.ID+"/run", map[string]any{}, &ex); err != nil {
		t.Fatalf("run workflow: %v", err)
	}
	_ = wsConn.Close(websocket.StatusGoingAway, "client closed mid-run")
	wsCancel()

	// Must pause cleanly at approval gate n9 (no backdoor!).
	waitExecStatus(t, ctx, c, ex.ID, domain.ExecutionPaused)

	// Approve the pending workflow approval gate -> OnDecide resumes from checkpoint to succeeded.
	var pending []domain.Approval
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/approvals?status=pending", nil, &pending); err != nil || len(pending) == 0 {
		t.Fatalf("expected pending workflow approval, got %+v err=%v", pending, err)
	}
	if err := c.DoJSON(ctx, http.MethodPost, "/api/v1/approvals/"+pending[0].ID+"/decide", map[string]string{
		"decision": "approved", "actor": "e2e:reviewer", "note": "resume ok",
	}, nil); err != nil {
		t.Fatalf("approve workflow gate: %v", err)
	}
	waitExecStatus(t, ctx, c, ex.ID, domain.ExecutionSucceeded)

	// Multimodal CLI parity check: real `vflow project list` and `vflow run list` subprocesses.
	cliCmd := exec.CommandContext(ctx, binPath, "project", "list", "--addr", addr, "--token", token, "--json")
	cliOut, err := cliCmd.CombinedOutput()
	if err != nil || !strings.Contains(string(cliOut), proj.ID) {
		t.Fatalf("CLI project list failed: err=%v out=%s", err, string(cliOut))
	}
	runCliCmd := exec.CommandContext(ctx, binPath, "run", "list", "--addr", addr, "--token", token, "--json")
	runCliOut, err := runCliCmd.CombinedOutput()
	if err != nil || !strings.Contains(string(runCliOut), "mock") {
		t.Fatalf("CLI run list failed: err=%v out=%s", err, string(runCliOut))
	}

	// AC-12: Real SIGKILL crash & restart recovery.
	_ = daemon1.Process.Kill()
	_, _ = daemon1.Process.Wait()

	db, err := storage.Open(ctx, filepath.Join(dataDir, "vflow.db"))
	if err != nil {
		t.Fatalf("open db for crash seed: %v", err)
	}
	crashTask, _ := db.CreateTask(ctx, domain.Task{
		ProjectID: proj.ID, ExecutionID: ex.ID, Key: "crash-e2e", Title: "In flight", Status: domain.TaskRunning,
	})
	now := time.Now().UTC()
	crashRun, _ := db.CreateRun(ctx, domain.Run{
		ProjectID: proj.ID, ExecutionID: ex.ID, TaskID: crashTask.ID, AgentID: "mock", Status: domain.RunRunning, StartedAt: &now,
	})
	_ = db.Close()

	daemon2 := startDaemon()
	defer func() {
		_ = daemon2.Process.Signal(syscall.SIGTERM)
		_, _ = daemon2.Process.Wait()
	}()

	var gotRun domain.Run
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/runs/"+crashRun.ID, nil, &gotRun); err != nil {
		t.Fatalf("get recovered run: %v", err)
	}
	if gotRun.Status != domain.RunInterrupted {
		t.Fatalf("expected run interrupted after real crash restart, got %s", gotRun.Status)
	}

	// AC-13: Verify auth token is never present in audit logs.
	var audits []domain.AuditLog
	if err := c.DoJSON(ctx, http.MethodGet, "/api/v1/audit?limit=100", nil, &audits); err != nil {
		t.Fatalf("list audit: %v", err)
	}
	for _, a := range audits {
		if strings.Contains(a.Detail, token) || strings.Contains(a.Resource, token) {
			t.Fatalf("auth token leaked into audit log: %+v", a)
		}
	}
}
