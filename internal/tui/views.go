package tui

import (
	"fmt"
	"strings"

	"github.com/charmbracelet/lipgloss"
)

func (m Model) View() string {
	header := headerStyle.Render(tr(m.locale, "title"))
	if pending := m.pendingApprovalCount(); pending > 0 {
		header = lipgloss.JoinHorizontal(lipgloss.Left, header, "  ", badgeAmber.Render(fmt.Sprintf("%d %s", pending, tr(m.locale, "pending"))))
	}

	tabKeys := []string{"tab_projects", "tab_tasks", "tab_approval", "tab_agents", "tab_caps", "tab_audit"}
	tabs := make([]string, 0, len(tabKeys))
	for i, k := range tabKeys {
		label := tr(m.locale, k)
		if i == m.tab {
			tabs = append(tabs, tabActiveStyle.Render(label))
		} else {
			tabs = append(tabs, tabInactiveStyle.Render(label))
		}
	}
	tabBar := strings.Join(tabs, " ")

	items := m.currentItems()
	bodyHeight := max(5, m.height-7)
	var listLines []string
	if len(items) == 0 {
		listLines = append(listLines, tr(m.locale, "empty"))
	} else {
		start := 0
		if m.cursor >= bodyHeight {
			start = m.cursor - bodyHeight + 1
		}
		end := min(len(items), start+bodyHeight)
		for i := start; i < end; i++ {
			item := items[i]
			line := fmt.Sprintf("  %s  %s", statusStyle(item.status).Render(item.status), item.label)
			if i == m.cursor {
				line = selectedRowStyle.Render("> " + item.status + "  " + item.label)
			}
			listLines = append(listLines, line)
		}
	}

	detail := m.currentDetail()
	if m.showHelp {
		detail = tr(m.locale, "help_title") + "\n\n" + tr(m.locale, "help_bar")
	}

	availW := max(24, m.width-8)
	leftWidth := availW / 2
	rightWidth := availW - leftWidth
	if leftWidth >= 30 && rightWidth >= 30 {
		// Balanced split when terminal is >= 68 cols.
	} else if availW >= 40 {
		leftWidth = availW / 2
		rightWidth = availW - leftWidth
	}

	leftStyle, rightStyle := paneStyle, paneFocusedStyle
	if !m.focusRight {
		leftStyle, rightStyle = paneFocusedStyle, paneStyle
	}
	leftPane := leftStyle.Width(leftWidth).Render(strings.Join(listLines, "\n"))
	rightPane := rightStyle.Width(rightWidth).Render(tr(m.locale, "detail") + "\n\n" + detail)
	body := lipgloss.JoinHorizontal(lipgloss.Top, leftPane, " ", rightPane)

	var footerText string
	if m.filtering {
		footerText = fmt.Sprintf("%s: %s_", tr(m.locale, "filter"), m.filter)
	} else {
		var parts []string
		if m.filter != "" {
			parts = append(parts, fmt.Sprintf("[%s: %s]", tr(m.locale, "filter"), m.filter))
		}
		if m.wsStatus != "" {
			parts = append(parts, m.wsStatus)
		}
		if m.statusText != "" {
			parts = append(parts, m.statusText)
		}
		parts = append(parts, tr(m.locale, "help_bar"))
		footerText = strings.Join(parts, "  |  ")
	}
	footer := footerStyle.Render(footerText)

	return strings.Join([]string{header, tabBar, body, footer}, "\n")
}

type listItem struct {
	label  string
	status string
}

func (m Model) currentItems() []listItem {
	var out []listItem
	switch m.tab {
	case TabProjects:
		for _, p := range m.filteredProjects() {
			out = append(out, listItem{label: p.Name + " (" + p.DefaultBranch + ")", status: "ready"})
		}
	case TabTasks:
		for _, t := range m.filteredTasks() {
			out = append(out, listItem{label: t.Title, status: string(t.Status)})
		}
	case TabApprovals:
		for _, a := range m.filteredApprovals() {
			out = append(out, listItem{label: fmt.Sprintf("[%s] %s", a.GateType, a.Reason), status: string(a.Status)})
		}
	case TabAgents:
		for _, a := range m.filteredAgents() {
			st := "offline"
			if a.Available && a.Healthy {
				st = "succeeded"
			} else if a.Available {
				st = "interrupted"
			}
			out = append(out, listItem{label: a.Name + " " + a.Version, status: st})
		}
	case TabCapabilities:
		for _, c := range m.filteredCapabilities() {
			out = append(out, listItem{label: fmt.Sprintf("%s/%s (%s)", c.Ecosystem, c.Name, c.Category), status: string(c.TrustStatus)})
		}
	case TabAudit:
		for _, l := range m.filteredAuditLogs() {
			out = append(out, listItem{label: fmt.Sprintf("%s %s %s", l.Actor, l.Action, l.Resource), status: l.PolicyDecision})
		}
	}
	return out
}

func (m Model) currentDetail() string {
	var b strings.Builder
	switch m.tab {
	case TabProjects:
		items := m.filteredProjects()
		if m.cursor < len(items) {
			p := items[m.cursor]
			fmt.Fprintf(&b, "Name: %s\nPath: %s\nBranch: %s\nStack: %s", p.Name, p.RepoPath, p.DefaultBranch, strings.Join(p.DetectedStack, ", "))
		}
	case TabTasks:
		items := m.filteredTasks()
		if m.cursor < len(items) {
			t := items[m.cursor]
			fmt.Fprintf(&b, "Title: %s\nStatus: %s\nAgent: %s\nPrompt: %s", t.Title, t.Status, t.AssignedAgentID, t.Prompt)
		}
		if len(m.liveEvents) > 0 {
			fmt.Fprintf(&b, "\n\n%s:\n", tr(m.locale, "live_logs"))
			for _, e := range m.liveEvents[:min(8, len(m.liveEvents))] {
				fmt.Fprintf(&b, "#%d %s (%s)\n", e.Seq, e.Type, e.Actor)
			}
		}
	case TabApprovals:
		items := m.filteredApprovals()
		if m.cursor < len(items) {
			a := items[m.cursor]
			fmt.Fprintf(&b, "Gate: %s\nRisk: %s\nStatus: %s\nReason: %s", a.GateType, a.RiskLevel, a.Status, a.Reason)
		}
	case TabAgents:
		items := m.filteredAgents()
		if m.cursor < len(items) {
			a := items[m.cursor]
			fmt.Fprintf(&b, "ID: %s\nAdapter: %s\nVersion: %s\nHealthy: %t\nDetail: %s\nNetwork: %t\nCaps: %s", a.ID, a.AdapterType, a.Version, a.Healthy, a.HealthDetail, a.NetworkRequired, strings.Join(a.Capabilities, ", "))
		}
	case TabCapabilities:
		items := m.filteredCapabilities()
		if m.cursor < len(items) {
			c := items[m.cursor]
			fmt.Fprintf(&b, "Name: %s\nEcosystem: %s\nCategory: %s\nTrust: %s\nSHA-256: %s\nSource: %s", c.Name, c.Ecosystem, c.Category, c.TrustStatus, c.ContentSHA256, c.SourcePath)
		}
	case TabAudit:
		items := m.filteredAuditLogs()
		if m.cursor < len(items) {
			l := items[m.cursor]
			fmt.Fprintf(&b, "Actor: %s\nAction: %s\nResource: %s\nDecision: %s\nDetail: %s", l.Actor, l.Action, l.Resource, l.PolicyDecision, l.Detail)
		}
	}
	return b.String()
}
