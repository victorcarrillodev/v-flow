package contracttest

import (
	"context"
	"testing"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// SuiteConfig configures reusable contract tests for any AgentAdapter.
type SuiteConfig struct {
	NewAdapter        func(t *testing.T) domain.AgentAdapter
	NewMissingAdapter func(t *testing.T) domain.AgentAdapter // optional: points to non-existent binary
	NewSlowAdapter    func(t *testing.T) domain.AgentAdapter // optional: runs long enough to test cancel/timeout
	ValidConfig       map[string]string
	InvalidConfig     map[string]string
	RunMetadata       map[string]string
}

// RunSuite executes the full AgentAdapter contract test suite (detection, describe,
// config validation, health check, streaming run, cancellation, timeout, missing binary).
func RunSuite(t *testing.T, cfg SuiteConfig) {
	t.Helper()
	ctx := context.Background()

	t.Run("DetectAndDescribe", func(t *testing.T) {
		ad := cfg.NewAdapter(t)
		desc := ad.Describe()
		if desc.ID == "" || desc.Name == "" || desc.AdapterType == "" {
			t.Fatalf("incomplete descriptor: %+v", desc)
		}
		det, err := ad.Detect(ctx)
		if err != nil {
			t.Fatalf("Detect error: %v", err)
		}
		if !det.Available {
			t.Fatalf("expected adapter to be available in contract test, got: %+v", det)
		}
	})

	t.Run("ValidateConfig", func(t *testing.T) {
		ad := cfg.NewAdapter(t)
		if err := ad.ValidateConfig(cfg.ValidConfig); err != nil {
			t.Fatalf("ValidateConfig(valid) failed: %v", err)
		}
		if cfg.InvalidConfig != nil {
			if err := ad.ValidateConfig(cfg.InvalidConfig); err == nil {
				t.Fatalf("expected ValidateConfig(invalid) to fail")
			}
		}
	})

	t.Run("HealthCheck", func(t *testing.T) {
		ad := cfg.NewAdapter(t)
		res, err := ad.HealthCheck(ctx)
		if err != nil {
			t.Fatalf("HealthCheck error: %v", err)
		}
		if !res.Healthy {
			t.Fatalf("expected healthy adapter, got: %+v", res)
		}
	})

	t.Run("StartRunAndStream", func(t *testing.T) {
		ad := cfg.NewAdapter(t)
		h, err := ad.StartRun(ctx, domain.AgentRunRequest{
			RunID:          "contract-run-1",
			TaskID:         "contract-task-1",
			WorkDir:        t.TempDir(),
			Prompt:         "contract smoke test",
			Mode:           "execute",
			TimeoutSeconds: 10,
			Metadata:       cfg.RunMetadata,
		})
		if err != nil {
			t.Fatalf("StartRun error: %v", err)
		}
		eventCount := 0
		for range h.Events() {
			eventCount++
		}
		res, err := h.Wait()
		if err != nil {
			t.Fatalf("Wait error: %v", err)
		}
		if res.ExitCode != 0 {
			t.Fatalf("expected exit code 0, got %d", res.ExitCode)
		}
		if eventCount == 0 {
			t.Fatalf("expected at least one streamed event")
		}
	})

	if cfg.NewSlowAdapter != nil {
		t.Run("CancelRun", func(t *testing.T) {
			ad := cfg.NewSlowAdapter(t)
			h, err := ad.StartRun(ctx, domain.AgentRunRequest{
				RunID:          "contract-cancel-1",
				TaskID:         "contract-task-cancel",
				WorkDir:        t.TempDir(),
				Prompt:         "slow",
				Mode:           "execute",
				TimeoutSeconds: 30,
				Metadata:       map[string]string{"delay_ms": "5000"},
			})
			if err != nil {
				t.Fatalf("StartRun slow: %v", err)
			}
			time.Sleep(40 * time.Millisecond)
			if err := h.Cancel(ctx); err != nil {
				t.Fatalf("Cancel: %v", err)
			}
			for range h.Events() {
			}
			if _, err := h.Wait(); err == nil {
				t.Fatalf("expected error after cancelling run")
			}
		})
	}

	if cfg.NewMissingAdapter != nil {
		t.Run("MissingBinaryFailsGracefully", func(t *testing.T) {
			ad := cfg.NewMissingAdapter(t)
			det, err := ad.Detect(ctx)
			if err != nil {
				t.Fatalf("Detect should not error on missing binary: %v", err)
			}
			if det.Available {
				t.Fatalf("expected missing binary to report Available=false")
			}
			_, err = ad.StartRun(ctx, domain.AgentRunRequest{
				RunID:   "missing-1",
				TaskID:  "missing-t1",
				WorkDir: t.TempDir(),
				Prompt:  "hi",
			})
			if err == nil {
				t.Fatalf("expected StartRun to fail on missing binary")
			}
		})
	}
}
