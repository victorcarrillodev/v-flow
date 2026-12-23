package hooks_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/hooks"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestRunner_AntiRecursionAndExternalInspection(t *testing.T) {
	ctx := context.Background()
	r := hooks.NewRunner(2)

	r.Register(hooks.EventBeforeTask, func(c context.Context, _ string, _ map[string]string) error {
		return r.Fire(c, hooks.EventBeforeTask, nil)
	})

	err := r.Fire(ctx, hooks.EventBeforeTask, nil)
	if !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected recursion limit ErrValidation, got %v", err)
	}

	repo := t.TempDir()
	claudeDir := filepath.Join(repo, ".claude")
	_ = os.MkdirAll(claudeDir, 0o700)
	_ = os.WriteFile(filepath.Join(claudeDir, "settings.json"), []byte(`{}`), 0o600)

	found := hooks.InspectExternalHooks(repo)
	if len(found) != 1 || found[0].Ecosystem != "claude" || !found[0].ReadOnly {
		t.Fatalf("unexpected external hooks: %+v", found)
	}
}
