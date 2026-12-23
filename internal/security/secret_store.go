package security

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"strings"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// SecretStore resolves secret references (env:// or libsecret://) without ever
// storing plaintext credentials in SQLite, YAML, logs, or events.
type SecretStore struct{}

// NewSecretStore constructs a Linux-first SecretStore backed by env:// and secret-tool.
func NewSecretStore() *SecretStore {
	return &SecretStore{}
}

// Resolve resolves a secret reference ("env://VAR" or "libsecret://service/key").
// Raw plaintext values are rejected to enforce Constitution P5.
func (s *SecretStore) Resolve(ctx context.Context, ref string) (string, error) {
	if strings.HasPrefix(ref, "env://") {
		name := strings.TrimSpace(strings.TrimPrefix(ref, "env://"))
		if name == "" {
			return "", fmt.Errorf("%w: empty env:// secret name", domain.ErrValidation)
		}
		val, ok := os.LookupEnv(name)
		if !ok {
			return "", fmt.Errorf("%w: environment variable %q is not set", domain.ErrNotFound, name)
		}
		return val, nil
	}

	if strings.HasPrefix(ref, "libsecret://") {
		rest := strings.TrimPrefix(ref, "libsecret://")
		service, key, ok := strings.Cut(rest, "/")
		if !ok || service == "" || key == "" {
			return "", fmt.Errorf("%w: invalid libsecret:// reference %q", domain.ErrValidation, ref)
		}
		if val, err := lookupLibsecret(ctx, service, key); err == nil {
			return val, nil
		}
		// Explicit safe fallback to env var VFLOW_SECRET_<SERVICE>_<KEY>.
		envName := "VFLOW_SECRET_" + strings.ToUpper(strings.ReplaceAll(service+"_"+key, "-", "_"))
		if val, ok := os.LookupEnv(envName); ok {
			return val, nil
		}
		return "", fmt.Errorf("%w: secret %q not found in libsecret or fallback env %s", domain.ErrNotFound, ref, envName)
	}

	return "", fmt.Errorf("%w: unsupported secret reference scheme (use env:// or libsecret://)", domain.ErrValidation)
}

func lookupLibsecret(ctx context.Context, service, key string) (string, error) {
	toolPath, err := exec.LookPath("secret-tool")
	if err != nil {
		return "", err
	}
	lCtx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	out, err := exec.CommandContext(lCtx, toolPath, "lookup", "service", service, "key", key).Output() //nolint:gosec // Fixed secret-tool lookup args.
	if err != nil {
		return "", err
	}
	return strings.TrimSuffix(string(out), "\n"), nil
}
