package cliagent_test

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/cliagent"
	"github.com/victorcarrillodev/v-flow/adapters/agents/contracttest"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func writeStubScript(t *testing.T, body string) string {
	t.Helper()
	p := filepath.Join(t.TempDir(), "stub-agent.sh")
	if err := os.WriteFile(p, []byte("#!/bin/sh\n"+body+"\n"), 0o700); err != nil {
		t.Fatalf("write stub: %v", err)
	}
	return p
}

func TestAllCLIAdapters_ContractSuites(t *testing.T) {
	okScript := writeStubScript(t, `
if [ "$1" = "--version" ]; then echo "stub-1.0.0"; exit 0; fi
echo '{"type":"progress","usage":{"input_tokens":5,"output_tokens":5}}'
echo "garbage-not-json-is-safe"
echo "completed"
`)
	slowScript := writeStubScript(t, `
if [ "$1" = "--version" ]; then echo "stub-slow-1.0.0"; exit 0; fi
sleep 30
`)
	missingPath := filepath.Join(t.TempDir(), "does-not-exist-bin")

	adapters := []struct {
		name        string
		makeAdapter func(bin string) domain.AgentAdapter
	}{
		{"claude", func(b string) domain.AgentAdapter { return cliagent.NewClaude(b) }},
		{"opencode", func(b string) domain.AgentAdapter { return cliagent.NewOpenCode(b) }},
		{"codex", func(b string) domain.AgentAdapter { return cliagent.NewCodex(b) }},
		{"gemini", func(b string) domain.AgentAdapter { return cliagent.NewGemini(b) }},
		{"antigravity", func(b string) domain.AgentAdapter { return cliagent.NewAntigravity(b) }},
		{"aider", func(b string) domain.AgentAdapter { return cliagent.NewAider(b) }},
		{"cursor", func(b string) domain.AgentAdapter { return cliagent.NewCursor(b) }},
		{"copilot", func(b string) domain.AgentAdapter { return cliagent.NewCopilot(b) }},
		{"qwen", func(b string) domain.AgentAdapter { return cliagent.NewQwen(b) }},
		{"generic-cli", func(b string) domain.AgentAdapter {
			return cliagent.NewGeneric("generic-cli", b, []string{"--prompt", "{{prompt}}"}, false)
		}},
	}

	for _, tc := range adapters {
		t.Run(tc.name, func(t *testing.T) {
			contracttest.RunSuite(t, contracttest.SuiteConfig{
				NewAdapter:        func(_ *testing.T) domain.AgentAdapter { return tc.makeAdapter(okScript) },
				NewSlowAdapter:    func(_ *testing.T) domain.AgentAdapter { return tc.makeAdapter(slowScript) },
				NewMissingAdapter: func(_ *testing.T) domain.AgentAdapter { return tc.makeAdapter(missingPath) },
				ValidConfig:       map[string]string{"binary_path": okScript},
				InvalidConfig:     map[string]string{"binary_path": "bad\x00path"},
			})
		})
	}
}

func TestCLIAdapter_BrokenBinaryReportedUnavailableAndUnhealthy(t *testing.T) {
	brokenScript := writeStubScript(t, `
echo "missing /opt/claude-code/bin/claude" >&2
exit 127
`)
	ad := cliagent.NewClaude(brokenScript)
	det, err := ad.Detect(context.Background())
	if err != nil {
		t.Fatalf("Detect returned unexpected error: %v", err)
	}
	if det.Available {
		t.Fatalf("expected broken binary (exit 127) to be unavailable, got %+v", det)
	}
	if !strings.Contains(det.Detail, "missing /opt/claude-code/bin/claude") {
		t.Fatalf("expected real stderr detail, got %q", det.Detail)
	}
	hr, err := ad.HealthCheck(context.Background())
	if err != nil {
		t.Fatalf("HealthCheck returned unexpected error: %v", err)
	}
	if hr.Healthy {
		t.Fatalf("expected broken binary to be unhealthy, got %+v", hr)
	}
}
