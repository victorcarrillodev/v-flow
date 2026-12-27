package security_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/security"
)

func TestSecretStore_EnvAndFallback(t *testing.T) {
	ctx := context.Background()
	fakeVal := "env-val-" + "99887766"
	t.Setenv("VFLOW_TEST_SECRET", fakeVal)

	store := security.NewSecretStore()
	got, err := store.Resolve(ctx, "env://VFLOW_TEST_SECRET")
	if err != nil || got != fakeVal {
		t.Fatalf("Resolve(env://) = %q, err=%v", got, err)
	}

	if _, err := store.Resolve(ctx, "env://VFLOW_MISSING_XYZ_999"); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for missing env var, got %v", err)
	}
	if _, err := store.Resolve(ctx, "plaintext-not-allowed"); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for invalid secret ref, got %v", err)
	}
}

func TestRedactor_ScrubsKnownAndPatternSecrets(t *testing.T) {
	r := security.NewRedactor()
	known := "custom-secret-" + "value-42"
	r.Register(known)

	bearer := "Bearer " + "abcdef0123456789abcdef0123456789"
	input := "auth=" + bearer + " known=" + known
	out := r.Redact(input)
	if strings.Contains(out, known) || strings.Contains(out, "abcdef0123456789abcdef0123456789") {
		t.Fatalf("redactor leaked secret: %q", out)
	}
	if !strings.Contains(out, "[REDACTED]") {
		t.Fatalf("expected [REDACTED] marker in %q", out)
	}
}

func TestWorktreeProcessSandbox_ContainmentAndEnvFilter(t *testing.T) {
	ctx := context.Background()
	root := t.TempDir()
	workDir := filepath.Join(root, "wt1")
	sb := security.NewWorktreeProcessSandbox(root)

	// Path traversal outside allowed root must be rejected.
	_, err := sb.Run(ctx, security.SandboxRequest{
		WorkDir: filepath.Join(root, "..", "outside"),
		Binary:  "/bin/sh",
		Args:    []string{"-c", "echo bad"},
	})
	if !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for traversal workdir, got %v", err)
	}

	secret := "hidden-env-" + "token-123"
	t.Setenv("SUPER_PRIVATE_KEY", secret)
	res, err := sb.Run(ctx, security.SandboxRequest{
		WorkDir: workDir,
		Binary:  "/bin/sh",
		Args:    []string{"-c", "echo ok:$SUPER_PRIVATE_KEY"},
		Timeout: 5 * time.Second,
	})
	if err != nil {
		t.Fatalf("sandbox run failed: %v", err)
	}
	if strings.Contains(res.Stdout, secret) {
		t.Fatalf("sandbox leaked env secret: %q", res.Stdout)
	}
	if !strings.Contains(res.Stdout, "ok:") {
		t.Fatalf("unexpected sandbox stdout: %q", res.Stdout)
	}
}

func TestRedactor_DeduplicatesRegisteredSecrets(t *testing.T) {
	r := security.NewRedactor()
	for i := 0; i < 10; i++ {
		r.Register("my-super-secret-value")
	}
	got := r.Redact("token=my-super-secret-value")
	if got != "token=[REDACTED]" {
		t.Fatalf("expected redacted token, got %q", got)
	}
}

func TestSandbox_RejectsSymlinkParentEscape(t *testing.T) {
	root := t.TempDir()
	outside := t.TempDir()
	link := filepath.Join(root, "escape")
	if err := os.Symlink(outside, link); err != nil {
		t.Fatalf("symlink: %v", err)
	}
	sb := security.NewWorktreeProcessSandbox(root)
	_, err := sb.Run(context.Background(), security.SandboxRequest{
		WorkDir: filepath.Join(link, "subdir"),
		Binary:  "/bin/true",
		Timeout: 5 * time.Second,
	})
	if !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for symlink parent escape, got %v", err)
	}
}
