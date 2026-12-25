package cli_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http/httptest"
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/cmd/vflow/cli"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/capability"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
)

func TestCLI_JSONCommandsEndToEnd(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	repo := filepath.Join(tmp, "repo")
	_ = os.MkdirAll(filepath.Join(repo, ".agents", "skills", "s1"), 0o700)
	_ = os.WriteFile(filepath.Join(repo, ".agents", "skills", "s1", "SKILL.md"), []byte("---\nname: s1\ndescription: d\n---\n"), 0o600)

	db, err := storage.Open(ctx, filepath.Join(tmp, "cli.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	bus := events.NewBus(db, nil)
	capReg := capability.NewRegistry(db, bus)
	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())

	token, _ := httpapi.LoadOrCreateToken(filepath.Join(tmp, "auth.token"))
	srv, err := httpapi.NewServer(httpapi.Config{
		Addr:    "127.0.0.1:0",
		Version: "cli-test",
		Token:   token,
		DB:      db,
		Bus:     bus,
		Hooks: httpapi.ServerHooks{
			DetectAgents: reg.DetectAll,
			ScanCapabilities: func(rctx context.Context, projectID string) (int, int, error) {
				p, err := db.GetProject(rctx, projectID)
				if err != nil {
					return 0, 0, err
				}
				sum, err := capReg.ScanProject(rctx, p.ID, p.RepoPath)
				return sum.Discovered, sum.Quarantined, err
			},
			TrustCapability: capReg.SetTrust,
		},
	})
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	runCLI := func(args ...string) string {
		t.Helper()
		var out bytes.Buffer
		cmd := cli.NewRootCommand(cli.BuildInfo{Version: "test"})
		cmd.SetOut(&out)
		cmd.SetErr(&out)
		fullArgs := append([]string{"--addr", ts.URL, "--token", token, "--json"}, args...)
		cmd.SetArgs(fullArgs)
		if err := cmd.Execute(); err != nil {
			t.Fatalf("CLI %v failed: %v (output: %s)", args, err, out.String())
		}
		return out.String()
	}

	var proj map[string]any
	if err := json.Unmarshal([]byte(runCLI("project", "add", "--name", "demo", "--path", repo)), &proj); err != nil {
		t.Fatalf("decode project add: %v", err)
	}
	projID := proj["id"].(string)

	var projects []map[string]any
	if err := json.Unmarshal([]byte(runCLI("project", "list")), &projects); err != nil || len(projects) != 1 {
		t.Fatalf("project list unexpected: %v err=%v", projects, err)
	}

	var agents []map[string]any
	if err := json.Unmarshal([]byte(runCLI("agents", "detect")), &agents); err != nil || len(agents) == 0 {
		t.Fatalf("agents detect unexpected: %v err=%v", agents, err)
	}

	var scan map[string]any
	if err := json.Unmarshal([]byte(runCLI("capabilities", "scan", projID)), &scan); err != nil {
		t.Fatalf("capabilities scan unexpected: %v", err)
	}

	var caps []domain.Capability
	if err := json.Unmarshal([]byte(runCLI("capabilities", "list", "--project", projID)), &caps); err != nil || len(caps) == 0 {
		t.Fatalf("capabilities list unexpected: %+v err=%v", caps, err)
	}

	var apps []domain.Approval
	if err := json.Unmarshal([]byte(runCLI("approval", "list", "--status", "pending")), &apps); err != nil || len(apps) == 0 {
		t.Fatalf("approval list unexpected: %+v err=%v", apps, err)
	}

	var decided domain.Approval
	if err := json.Unmarshal([]byte(runCLI("approval", "approve", apps[0].ID, "--note", "approved via cli")), &decided); err != nil || decided.Status != domain.ApprovalApproved {
		t.Fatalf("approval approve unexpected: %+v err=%v", decided, err)
	}

	var trusted domain.Capability
	if err := json.Unmarshal([]byte(runCLI("capabilities", "trust", caps[0].ID, "--status", "trusted", "--note", "cli ok")), &trusted); err != nil || trusted.TrustStatus != domain.TrustTrusted {
		t.Fatalf("capabilities trust unexpected: %+v err=%v", trusted, err)
	}

	var runs []domain.Run
	if err := json.Unmarshal([]byte(runCLI("run", "list")), &runs); err != nil {
		t.Fatalf("run list unexpected: %v", err)
	}

	var audits []domain.AuditLog
	if err := json.Unmarshal([]byte(runCLI("audit", "list", "--limit", "10")), &audits); err != nil || len(audits) == 0 {
		t.Fatalf("audit list unexpected: %+v err=%v", audits, err)
	}
}

func TestWebCommand_MissingDistReturnsClearError(t *testing.T) {
	missingDir := filepath.Join(t.TempDir(), "does-not-exist")
	cmd := cli.NewRootCommand(cli.BuildInfo{Version: "test"})
	cmd.SetArgs([]string{"web", "--dir", missingDir})
	err := cmd.Execute()
	if err == nil || !bytes.Contains([]byte(err.Error()), []byte("index.html")) {
		t.Fatalf("expected clear missing index.html error, got %v", err)
	}
}
