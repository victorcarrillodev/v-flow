package security

import (
	"regexp"
	"strings"
	"sync"
)

const redactedMarker = "[REDACTED]"

var defaultSecretPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)\b(Bearer\s+)[A-Za-z0-9._\-]{20,}`),
	regexp.MustCompile(`\bsk-(?:proj-)?[A-Za-z0-9_\-]{20,}\b`),
	regexp.MustCompile(`\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})\b`),
	regexp.MustCompile(`\bAIzaSy[A-Za-z0-9_\-]{20,}\b`),
	regexp.MustCompile(`(?s)-----BEGIN [A-Z ]*PRIVATE KEY-----.*?-----END [A-Z ]*PRIVATE KEY-----`),
}

// Redactor scrubs both dynamically registered secret values and common token
// patterns from logs, events, and artifacts.
type Redactor struct {
	mu      sync.RWMutex
	seen    map[string]struct{}
	secrets []string
}

// NewRedactor creates a thread-safe secret Redactor.
func NewRedactor() *Redactor {
	return &Redactor{seen: make(map[string]struct{})}
}

// Register adds a known secret value to be scrubbed from all future output.
func (r *Redactor) Register(secret string) {
	if len(secret) < 6 {
		return
	}
	r.mu.Lock()
	if r.seen == nil {
		r.seen = make(map[string]struct{})
	}
	if _, ok := r.seen[secret]; !ok {
		r.seen[secret] = struct{}{}
		r.secrets = append(r.secrets, secret)
	}
	r.mu.Unlock()
}

// Redact replaces known secrets and matched credential patterns with [REDACTED].
func (r *Redactor) Redact(input string) string {
	out := input
	r.mu.RLock()
	for _, s := range r.secrets {
		if strings.Contains(out, s) {
			out = strings.ReplaceAll(out, s, redactedMarker)
		}
	}
	r.mu.RUnlock()

	for i, re := range defaultSecretPatterns {
		if i == 0 {
			out = re.ReplaceAllString(out, "${1}"+redactedMarker)
			continue
		}
		out = re.ReplaceAllString(out, redactedMarker)
	}
	return out
}
