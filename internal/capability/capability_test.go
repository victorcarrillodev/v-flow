package capability_test

import (
	"context"
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/capability"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

func TestDiscoveryQuarantineHashChangeAndResolver(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	repo := filepath.Join(tmp, "repo")

	// Seed files across multiple ecosystems and categories.
	mustWrite := func(rel, content string) {
		t.Helper()
		full := filepath.Join(repo, filepath.FromSlash(rel))
		if err := os.MkdirAll(filepath.Dir(full), 0o700); err != nil {
			t.Fatalf("mkdir: %v", err)
		}
		if err := os.WriteFile(full, []byte(content), 0o600); err != nil {
			t.Fatalf("write: %v", err)
		}
	}
	mustWrite("AGENTS.md", "# rules\n")
	mustWrite(".agents/skills/demo/SKILL.md", "---\nname: demo\ndescription: d\n---\nbody\n")
	mustWrite(".mcp.json", `{"mcpServers":{}}`)
	mustWrite("CLAUDE.md", "# claude\n")
	mustWrite("GEMINI.md", "# gemini\n")

	db, err := storage.Open(ctx, filepath.Join(tmp, "cap.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	proj, _ := db.CreateProject(ctx, domain.Project{Name: "p", RepoPath: repo})
	reg := capability.NewRegistry(db, nil)

	sum, err := reg.ScanProject(ctx, proj.ID, repo)
	if err != nil {
		t.Fatalf("ScanProject: %v", err)
	}
	if sum.Discovered < 5 || sum.Quarantined != sum.Discovered {
		t.Fatalf("expected all discovered capabilities quarantined, got %+v", sum)
	}

	caps, _ := db.ListCapabilities(ctx, proj.ID)
	resolver := capability.NewResolver(policy.NewEngine(domain.AutonomySupervised))

	// Quarantined capabilities MUST be excluded.
	res := resolver.Resolve(caps, "claude")
	if len(res.Authorized) != 0 || len(res.Excluded) != len(caps) {
		t.Fatalf("expected all quarantined excluded, got auth=%d excl=%d", len(res.Authorized), len(res.Excluded))
	}

	// Approve first capability -> now resolved.
	target := caps[0]
	if _, err := reg.SetTrust(ctx, target.ID, domain.TrustTrusted, "user:vic", "app-1", "reviewed"); err != nil {
		t.Fatalf("SetTrust: %v", err)
	}
	capsAfter, _ := db.ListCapabilities(ctx, proj.ID)
	resAfter := resolver.Resolve(capsAfter, "claude")
	if len(resAfter.Authorized) != 1 || resAfter.Authorized[0].Capability.ID != target.ID {
		t.Fatalf("expected 1 authorized capability, got %+v", resAfter.Authorized)
	}

	// Modify file content -> hash changes -> automatic re-quarantine!
	mustWrite(target.SourcePath, "# modified content triggering re-quarantine\n")
	sum2, err := reg.ScanProject(ctx, proj.ID, repo)
	if err != nil {
		t.Fatalf("ScanProject 2: %v", err)
	}
	if sum2.Quarantined != 1 {
		t.Fatalf("expected 1 re-quarantined capability on hash change, got %+v", sum2)
	}
	reloaded, _ := db.GetCapability(ctx, target.ID)
	if reloaded.TrustStatus != domain.TrustQuarantined || reloaded.Metadata["previous_sha256"] == "" {
		t.Fatalf("expected re-quarantined with previous_sha256, got %+v", reloaded)
	}
}
