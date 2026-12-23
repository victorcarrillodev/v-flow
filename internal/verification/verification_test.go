package verification_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	"github.com/victorcarrillodev/v-flow/internal/verification"
)

func TestDetectAndVerificationEngine(t *testing.T) {
	ctx := context.Background()
	repo := t.TempDir()
	_ = os.WriteFile(filepath.Join(repo, "go.mod"), []byte("module demo\n"), 0o600)

	yamlDraft, stack, err := verification.GenerateConfigDraftYAML(repo)
	if err != nil {
		t.Fatalf("GenerateConfigDraftYAML: %v", err)
	}
	if len(stack) != 1 || stack[0] != "go" || !strings.Contains(yamlDraft, "go vet") {
		t.Fatalf("unexpected draft: stack=%v yaml=%s", stack, yamlDraft)
	}

	art := storage.NewFileArtifactStore(t.TempDir())
	eng := verification.NewEngine(art, []verification.CheckSpec{
		{Level: "static", Name: "ok", Command: "echo ok", Required: true},
	})
	rep, err := eng.Verify(ctx, domain.Task{ID: "t1", ProjectID: "p1"}, domain.Workspace{RunID: "r1", WorktreePath: repo}, domain.DiffReport{})
	if err != nil || rep.Status != "passed" || len(rep.ArtifactSHA) != 64 {
		t.Fatalf("expected passed report with artifact, got %+v err=%v", rep, err)
	}

	failEng := verification.NewEngine(art, []verification.CheckSpec{
		{Level: "unit", Name: "fail", Command: "exit 2", Required: true},
	})
	failRep, err := failEng.Verify(ctx, domain.Task{ID: "t1", ProjectID: "p1"}, domain.Workspace{RunID: "r1", WorktreePath: repo}, domain.DiffReport{})
	if err != nil || failRep.Status != "failed" {
		t.Fatalf("expected failed report, got %+v err=%v", failRep, err)
	}
}
