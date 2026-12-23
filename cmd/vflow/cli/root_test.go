package cli_test

import (
	"bytes"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/cmd/vflow/cli"
)

func TestRootCommand_VersionAndSubcommands(t *testing.T) {
	var out bytes.Buffer
	cmd := cli.NewRootCommand(cli.BuildInfo{
		Version:   "0.1.0-test",
		Commit:    "abc123",
		BuildDate: "2026-12-23",
	})
	cmd.SetOut(&out)
	cmd.SetErr(&out)
	cmd.SetArgs([]string{"--version"})

	if err := cmd.Execute(); err != nil {
		t.Fatalf("--version failed: %v", err)
	}
	if !strings.Contains(out.String(), "0.1.0-test") {
		t.Fatalf("unexpected version output: %q", out.String())
	}

	wantSubs := []string{
		"daemon", "project", "agents", "capabilities",
		"task", "workflow", "execution", "approval",
		"audit", "web", "tui",
	}
	present := map[string]bool{}
	for _, sub := range cmd.Commands() {
		present[sub.Name()] = true
	}
	for _, name := range wantSubs {
		if !present[name] {
			t.Fatalf("expected subcommand %q to be registered", name)
		}
	}
}
