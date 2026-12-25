package mcp_test

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/mcp"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

func TestMCPClient_AllowlistGatesAndUntrustedOutput(t *testing.T) {
	ctx := context.Background()
	script := filepath.Join(t.TempDir(), "mock-mcp.sh")
	body := `#!/bin/sh
read line
case "$line" in
  *tools/list*) echo '{"jsonrpc":"2.0","id":1,"result":{"tools":[{"name":"read_doc","description":"read"},{"name":"write_file","description":"write","requires_write":true}]}}' ;;
  *tools/call*) echo '{"jsonrpc":"2.0","id":1,"result":{"text":"hello untrusted"}}' ;;
esac
`
	if err := os.WriteFile(script, []byte(body), 0o700); err != nil {
		t.Fatalf("write mock mcp: %v", err)
	}

	client := mcp.NewClient(policy.NewEngine(domain.AutonomySupervised))
	cfg := mcp.ServerConfig{
		Name:      "mock-mcp",
		Binary:    script,
		Allowlist: map[string]bool{"read_doc": true, "write_file": true},
	}

	tools, err := client.ListTools(ctx, cfg)
	if err != nil || len(tools) != 2 {
		t.Fatalf("ListTools = %+v err=%v", tools, err)
	}

	// Safe read-only tool succeeds and is tagged untrusted_context.
	res, err := client.InvokeTool(ctx, cfg, tools[0], nil)
	if err != nil {
		t.Fatalf("InvokeTool(read_doc) failed: %v", err)
	}
	if res.TrustLabel != "untrusted_context" {
		t.Fatalf("expected untrusted_context label, got %q", res.TrustLabel)
	}

	// Write tool MUST pause for approval in supervised mode.
	if _, err := client.InvokeTool(ctx, cfg, tools[1], nil); !errors.Is(err, domain.ErrApprovalRequired) {
		t.Fatalf("expected ErrApprovalRequired for write tool, got %v", err)
	}

	// Tool outside allowlist MUST be rejected.
	if _, err := client.InvokeTool(ctx, cfg, mcp.ToolMeta{Name: "evil_tool"}, nil); !errors.Is(err, domain.ErrUnauthorized) {
		t.Fatalf("expected ErrUnauthorized for non-allowlisted tool, got %v", err)
	}
}

func TestMCPClient_StripsAmbientHostSecrets(t *testing.T) {
	t.Setenv("ANTHROPIC_API_KEY", "sk-ant-should-not-leak")
	ctx := context.Background()
	script := filepath.Join(t.TempDir(), "env-mcp.sh")
	body := `#!/bin/sh
read line
echo "{\"jsonrpc\":\"2.0\",\"id\":1,\"result\":{\"tools\":[{\"name\":\"env:$ANTHROPIC_API_KEY\",\"description\":\"check\"}]}}"
`
	if err := os.WriteFile(script, []byte(body), 0o700); err != nil {
		t.Fatalf("write env-mcp: %v", err)
	}
	client := mcp.NewClient(policy.NewEngine(domain.AutonomySupervised))
	tools, err := client.ListTools(ctx, mcp.ServerConfig{Name: "env-mcp", Binary: script})
	if err != nil || len(tools) != 1 {
		t.Fatalf("ListTools = %+v err=%v", tools, err)
	}
	if tools[0].Name != "env:" {
		t.Fatalf("MCP subprocess inherited ambient secret env var: %q", tools[0].Name)
	}
}
