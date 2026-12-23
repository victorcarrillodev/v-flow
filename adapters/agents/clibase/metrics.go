package clibase

import (
	"encoding/json"
	"regexp"
	"strconv"
	"strings"
)

// UsageMetrics holds best-effort token and cost figures extracted from CLI output.
type UsageMetrics struct {
	InputTokens  int
	OutputTokens int
	TotalTokens  int
	CostUSD      float64
}

// Add accumulates metrics from another parsed event.
func (u *UsageMetrics) Add(other UsageMetrics) {
	u.InputTokens += other.InputTokens
	u.OutputTokens += other.OutputTokens
	u.TotalTokens += other.TotalTokens
	u.CostUSD += other.CostUSD
}

var (
	reTokens = regexp.MustCompile(`(?i)\btokens?\s*[:=]\s*(\d+)\b`)
	reCost   = regexp.MustCompile(`(?i)\bcost(?:_usd)?\s*[:=]\s*\$?([0-9]+(?:\.[0-9]+)?)\b`)
)

type jsonMetricsEnvelope struct {
	InputTokens  int     `json:"input_tokens"`
	OutputTokens int     `json:"output_tokens"`
	TotalTokens  int     `json:"total_tokens"`
	CostUSD      float64 `json:"cost_usd"`
	Usage        *struct {
		InputTokens  int     `json:"input_tokens"`
		OutputTokens int     `json:"output_tokens"`
		TotalTokens  int     `json:"total_tokens"`
		CostUSD      float64 `json:"cost_usd"`
	} `json:"usage"`
}

// ParseBestEffortMetrics attempts to extract token/cost metrics from JSON or text CLI lines.
// Malformed lines are safely ignored.
func ParseBestEffortMetrics(line string) (UsageMetrics, bool) {
	trimmed := strings.TrimSpace(line)
	if trimmed == "" {
		return UsageMetrics{}, false
	}

	if strings.HasPrefix(trimmed, "{") {
		var env jsonMetricsEnvelope
		if err := json.Unmarshal([]byte(trimmed), &env); err == nil {
			m := UsageMetrics{
				InputTokens:  env.InputTokens,
				OutputTokens: env.OutputTokens,
				TotalTokens:  env.TotalTokens,
				CostUSD:      env.CostUSD,
			}
			if env.Usage != nil {
				m.InputTokens += env.Usage.InputTokens
				m.OutputTokens += env.Usage.OutputTokens
				m.TotalTokens += env.Usage.TotalTokens
				m.CostUSD += env.Usage.CostUSD
			}
			if m.TotalTokens == 0 && (m.InputTokens > 0 || m.OutputTokens > 0) {
				m.TotalTokens = m.InputTokens + m.OutputTokens
			}
			if m.TotalTokens > 0 || m.CostUSD > 0 {
				return m, true
			}
		}
		return UsageMetrics{}, false
	}

	var m UsageMetrics
	found := false
	if match := reTokens.FindStringSubmatch(trimmed); len(match) == 2 {
		if n, err := strconv.Atoi(match[1]); err == nil {
			m.TotalTokens = n
			found = true
		}
	}
	if match := reCost.FindStringSubmatch(trimmed); len(match) == 2 {
		if c, err := strconv.ParseFloat(match[1], 64); err == nil {
			m.CostUSD = c
			found = true
		}
	}
	return m, found
}
