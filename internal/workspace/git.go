package workspace

import (
	"bytes"
	"context"
	"fmt"
	"os/exec"
	"regexp"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

var slugSanitizer = regexp.MustCompile(`[^a-zA-Z0-9._-]+`)

func sanitizeSlug(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return "task"
	}
	s = slugSanitizer.ReplaceAllString(s, "-")
	s = strings.Trim(s, "-.")
	if s == "" {
		return "task"
	}
	if len(s) > 32 {
		s = s[:32]
	}
	return strings.ToLower(s)
}

func runGit(ctx context.Context, dir string, args ...string) (string, error) {
	cmd := exec.CommandContext(ctx, "git", args...)
	cmd.Dir = dir
	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	if err := cmd.Run(); err != nil {
		return "", fmt.Errorf("git %s: %w (%s)", strings.Join(args, " "), err, strings.TrimSpace(stderr.String()))
	}
	return stdout.String(), nil
}

func parseNumStat(raw string) []domain.DiffFileStat {
	var stats []domain.DiffFileStat
	for _, line := range strings.Split(strings.TrimSpace(raw), "\n") {
		if line == "" {
			continue
		}
		parts := strings.SplitN(line, "\t", 3)
		if len(parts) != 3 {
			continue
		}
		var add, del int
		_, _ = fmt.Sscanf(parts[0], "%d", &add)
		_, _ = fmt.Sscanf(parts[1], "%d", &del)
		stats = append(stats, domain.DiffFileStat{
			Path:      parts[2],
			Status:    "modified",
			Additions: add,
			Deletions: del,
		})
	}
	return stats
}
