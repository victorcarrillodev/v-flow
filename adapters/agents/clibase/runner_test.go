package clibase_test

import (
	"context"
	"strings"
	"testing"
	"time"

	"github.com/victorcarrillodev/v-flow/adapters/agents/clibase"
)

func TestFilterEnv_DropsUnlistedSecrets(t *testing.T) {
	fakeSecret := "super-" + "sec-ret-123"
	env := []string{
		"PATH=/usr/bin",
		"HOME=/home/test",
		"XDG_CONFIG_HOME=/home/test/.config",
		"ALLOWED_VAR=ok",
		"SECRET_API_KEY=" + fakeSecret,
	}

	filtered := clibase.FilterEnv(env, []string{"ALLOWED_VAR"}, map[string]string{"EXTRA": "yes"})
	joined := strings.Join(filtered, "\n")
	if strings.Contains(joined, fakeSecret) || strings.Contains(joined, "SECRET_API_KEY") {
		t.Fatalf("FilterEnv leaked secret env var: %s", joined)
	}
	for _, want := range []string{"PATH=/usr/bin", "ALLOWED_VAR=ok", "EXTRA=yes", "XDG_CONFIG_HOME=/home/test/.config"} {
		if !strings.Contains(joined, want) {
			t.Fatalf("FilterEnv missing %q in %s", want, joined)
		}
	}
}

func TestStart_StreamingMetricsTimeoutAndCancel(t *testing.T) {
	ctx := context.Background()
	h, err := clibase.Start(ctx, clibase.CommandSpec{
		Binary:  "/bin/sh",
		Args:    []string{"-c", `echo '{"usage":{"input_tokens":10,"output_tokens":5,"cost_usd":0.01}}'; echo "done"`},
		WorkDir: t.TempDir(),
		Timeout: 5 * time.Second,
	})
	if err != nil {
		t.Fatalf("Start: %v", err)
	}
	var lines []string
	for evt := range h.Events() {
		lines = append(lines, evt.Message)
	}
	res, err := h.Wait()
	if err != nil {
		t.Fatalf("Wait: %v", err)
	}
	if res.TotalTokens != 15 || res.Summary != "done" || len(lines) < 2 {
		t.Fatalf("unexpected result: %+v lines=%v", res, lines)
	}

	// Timeout enforcement
	hTimeout, err := clibase.Start(ctx, clibase.CommandSpec{
		Binary:      "/bin/sh",
		Args:        []string{"-c", "sleep 10"},
		WorkDir:     t.TempDir(),
		Timeout:     200 * time.Millisecond,
		GracePeriod: 100 * time.Millisecond,
	})
	if err != nil {
		t.Fatalf("Start timeout: %v", err)
	}
	for range hTimeout.Events() {
	}
	if _, err := hTimeout.Wait(); err == nil {
		t.Fatalf("expected timeout error")
	}

	// Cancel process group
	hCancel, err := clibase.Start(ctx, clibase.CommandSpec{
		Binary:      "/bin/sh",
		Args:        []string{"-c", "sleep 30 & wait"},
		WorkDir:     t.TempDir(),
		GracePeriod: 100 * time.Millisecond,
	})
	if err != nil {
		t.Fatalf("Start cancel: %v", err)
	}
	time.Sleep(50 * time.Millisecond)
	if err := hCancel.Cancel(ctx); err != nil {
		t.Fatalf("Cancel: %v", err)
	}
	for range hCancel.Events() {
	}
	if _, err := hCancel.Wait(); err == nil {
		t.Fatalf("expected error after cancel")
	}
}

func TestParseBestEffortMetrics_MalformedSafe(t *testing.T) {
	if _, ok := clibase.ParseBestEffortMetrics("{not json"); ok {
		t.Fatalf("expected malformed json to return false")
	}
	m, ok := clibase.ParseBestEffortMetrics("tokens=42 cost=0.25")
	if !ok || m.TotalTokens != 42 || m.CostUSD != 0.25 {
		t.Fatalf("unexpected text metrics: %+v ok=%v", m, ok)
	}
}

func TestStart_OversizedLineTruncatesWithoutCrashing(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	// Emit a >1.1 MiB line followed by a normal line.
	h, err := clibase.Start(ctx, clibase.CommandSpec{
		Binary:  "/bin/sh",
		Args:    []string{"-c", "head -c 1150000 /dev/zero | tr '\\0' 'a'; printf '\\nDONE\\n'"},
		WorkDir: t.TempDir(),
	})
	if err != nil {
		t.Fatalf("Start oversized: %v", err)
	}
	var lines []string
	for ev := range h.Events() {
		lines = append(lines, ev.Message)
	}
	res, err := h.Wait()
	if err != nil {
		t.Fatalf("Wait oversized failed: %v", err)
	}
	if res.ExitCode != 0 {
		t.Fatalf("expected exit 0, got %d", res.ExitCode)
	}
	joined := strings.Join(lines, "\n")
	if !strings.Contains(joined, "DONE") {
		t.Fatalf("expected trailing DONE line after oversized line, got %d events", len(lines))
	}
}
