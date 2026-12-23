package logging_test

import (
	"bytes"
	"context"
	"encoding/json"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/logging"
)

func TestLogger_CorrelationIDAndRedaction(t *testing.T) {
	var buf bytes.Buffer
	secret := "fake-tok" + "en-value-98765"
	redactor := func(s string) string {
		return strings.ReplaceAll(s, secret, "[REDACTED]")
	}

	logger := logging.NewLogger(&buf, "info", "json", redactor)
	ctx := logging.WithCorrelationID(context.Background(), "corr-123")
	logger.InfoContext(ctx, "calling with "+secret, "api_key", secret, "nested", map[string]string{"k": "v"})

	var entry map[string]any
	if err := json.Unmarshal(buf.Bytes(), &entry); err != nil {
		t.Fatalf("log output is not valid JSON: %v (%s)", err, buf.String())
	}

	if got := entry["correlation_id"]; got != "corr-123" {
		t.Fatalf("got correlation_id %v, want corr-123", got)
	}
	if strings.Contains(buf.String(), secret) {
		t.Fatalf("log output leaked secret: %s", buf.String())
	}
	if got := entry["api_key"]; got != "[REDACTED]" {
		t.Fatalf("got api_key %v, want [REDACTED]", got)
	}
}
