package mock_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/contracttest"
	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestMockAdapter_ContractSuite(t *testing.T) {
	contracttest.RunSuite(t, contracttest.SuiteConfig{
		NewAdapter:     func(_ *testing.T) domain.AgentAdapter { return mock.New() },
		NewSlowAdapter: func(_ *testing.T) domain.AgentAdapter { return mock.New() },
		ValidConfig:    map[string]string{"delay_ms": "10"},
		InvalidConfig:  map[string]string{"delay_ms": "not-a-number"},
	})
}

func TestMockAdapter_EdgeCases(t *testing.T) {
	ad := mock.New()
	if err := ad.ValidateConfig(map[string]string{"delay_ms": "-5"}); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for negative delay_ms, got %v", err)
	}

	// Pre-cancelled context must abort without writing files.
	workDir := t.TempDir()
	cancelledCtx, cancel := context.WithCancel(context.Background())
	cancel()
	h, err := ad.StartRun(cancelledCtx, domain.AgentRunRequest{
		WorkDir:  workDir,
		Metadata: map[string]string{"write_files": `{"should_not_exist.txt":"nope"}`},
	})
	if err != nil {
		t.Fatalf("StartRun: %v", err)
	}
	for range h.Events() {
	}
	if _, waitErr := h.Wait(); !errors.Is(waitErr, context.Canceled) {
		t.Fatalf("expected context.Canceled, got %v", waitErr)
	}
	if _, statErr := os.Stat(filepath.Join(workDir, "should_not_exist.txt")); !os.IsNotExist(statErr) {
		t.Fatalf("pre-cancelled run must not write files")
	}

	// Path containment allows a..b.txt while rejecting ../escape.txt.
	rootDir := t.TempDir()
	subWork := filepath.Join(rootDir, "wt")
	_ = os.MkdirAll(subWork, 0o700)
	h2, err := ad.StartRun(context.Background(), domain.AgentRunRequest{
		WorkDir:  subWork,
		Metadata: map[string]string{"write_files": `{"a..b.txt":"ok","../escape.txt":"bad"}`},
	})
	if err != nil {
		t.Fatalf("StartRun write_files: %v", err)
	}
	for range h2.Events() {
	}
	if _, waitErr := h2.Wait(); waitErr != nil {
		t.Fatalf("Wait write_files: %v", waitErr)
	}
	if _, statErr := os.Stat(filepath.Join(subWork, "a..b.txt")); statErr != nil {
		t.Fatalf("expected a..b.txt to be written: %v", statErr)
	}
	if _, statErr := os.Stat(filepath.Join(rootDir, "escape.txt")); !os.IsNotExist(statErr) {
		t.Fatalf("../escape.txt must not be written outside workdir")
	}
}
