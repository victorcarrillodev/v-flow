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
	var listLines []string
	if len(items) == 0 {
		listLines = append(listLines, tr(m.locale, "empty"))
	} else {
		for i, item := range items {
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

	leftWidth := (m.width / 2) - 4
	if leftWidth < 30 {
		leftWidth = 30
	}
	rightWidth := m.width - leftWidth - 8
	if rightWidth < 30 {
		rightWidth = 30
	}

	leftStyle, rightStyle := paneStyle, paneFocusedStyle
	if !m.focusRight {
		leftStyle, rightStyle = paneFocusedStyle, paneStyle
	}
	leftPane := leftStyle.Width(leftWidth).Render(strings.Join(listLines, "\n"))
	rightPane := rightStyle.Width(rightWidth).Render(tr(m.locale, "detail") + "\n\n" + detail)
	body := lipgloss.JoinHorizontal(lipgloss.Top, leftPane, " ", rightPane)

	footer := footerStyle.Render(tr(m.locale, "help_bar"))
	if m.filtering {
		footer = footerStyle.Render(fmt.Sprintf("%s: %s_", tr(m.locale, "filter"), m.filter))
	} else if m.statusText != "" {
		footer = footerStyle.Render(m.statusText + "  |  " + tr(m.locale, "help_bar"))
	}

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
		for _, p := range m.projects {
			if matchesFilter(m.filter, p.Name, p.RepoPath) {
				out = append(out, listItem{label: p.Name + " (" + p.DefaultBranch + ")", status: "ready"})
			}
		}
	case TabTasks:
		for _, t := range m.tasks {
			if matchesFilter(m.filter, t.Title, t.Key, string(t.Status)) {
				out = append(out, listItem{label: t.Title, status: string(t.Status)})
			}
		}
	case TabApprovals:
		for _, a := range m.approvals {
			if matchesFilter(m.filter, a.Reason, string(a.GateType), string(a.Status)) {
				out = append(out, listItem{label: fmt.Sprintf("[%s] %s", a.GateType, a.Reason), status: string(a.Status)})
			}
		}
	case TabAgents:
		for _, a := range m.agents {
			st := "offline"
			if a.Available {
				st = "succeeded"
			}
			if matchesFilter(m.filter, a.ID, a.Name, a.Version) {
				out = append(out, listItem{label: a.Name + " " + a.Version, status: st})
			}
		}
	case TabCapabilities:
		for _, c := range m.capabilities {
			if matchesFilter(m.filter, c.Name, c.Category, c.Ecosystem, string(c.TrustStatus)) {
				out = append(out, listItem{label: fmt.Sprintf("%s/%s (%s)", c.Ecosystem, c.Name, c.Category), status: string(c.TrustStatus)})
			}
		}
	case TabAudit:
		for _, l := range m.auditLogs {
			if matchesFilter(m.filter, l.Actor, l.Resource, l.Action, l.Result) {
				out = append(out, listItem{label: fmt.Sprintf("%s %s %s", l.Actor, l.Action, l.Resource), status: l.PolicyDecision})
			}
		}
	}
	return out
}

func (m Model) currentDetail() string {
	var b strings.Builder
	switch m.tab {
	case TabProjects:
		if m.cursor < len(m.projects) {
			p := m.projects[m.cursor]
			fmt.Fprintf(&b, "Name: %s\nPath: %s\nBranch: %s\nStack: %s", p.Name, p.RepoPath, p.DefaultBranch, strings.Join(p.DetectedStack, ", "))
		}
	case TabTasks:
		if m.cursor < len(m.tasks) {
			t := m.tasks[m.cursor]
			fmt.Fprintf(&b, "Title: %s\nStatus: %s\nAgent: %s\nPrompt: %s", t.Title, t.Status, t.AssignedAgentID, t.Prompt)
		}
		if len(m.liveEvents) > 0 {
			fmt.Fprintf(&b, "\n\n%s:\n", tr(m.locale, "live_logs"))
			for _, e := range m.liveEvents[:min(5, len(m.liveEvents))] {
				fmt.Fprintf(&b, "#%d %s (%s)\n", e.Seq, e.Type, e.Actor)
			}
		}
	case TabApprovals:
		if m.cursor < len(m.approvals) {
			a := m.approvals[m.cursor]
			fmt.Fprintf(&b, "Gate: %s\nRisk: %s\nStatus: %s\nReason: %s", a.GateType, a.RiskLevel, a.Status, a.Reason)
		}
	case TabAgents:
		if m.cursor < len(m.agents) {
			a := m.agents[m.cursor]
			fmt.Fprintf(&b, "ID: %s\nAdapter: %s\nVersion: %s\nNetwork: %t\nCaps: %s", a.ID, a.AdapterType, a.Version, a.NetworkRequired, strings.Join(a.Capabilities, ", "))
		}
	case TabCapabilities:
		if m.cursor < len(m.capabilities) {
			c := m.capabilities[m.cursor]
			fmt.Fprintf(&b, "Name: %s\nEcosystem: %s\nCategory: %s\nTrust: %s\nSHA-256: %s\nSource: %s", c.Name, c.Ecosystem, c.Category, c.TrustStatus, c.ContentSHA256, c.SourcePath)
		}
	case TabAudit:
		if m.cursor < len(m.auditLogs) {
			l := m.auditLogs[m.cursor]
			fmt.Fprintf(&b, "Actor: %s\nAction: %s\nResource: %s\nDecision: %s\nDetail: %s", l.Actor, l.Action, l.Resource, l.PolicyDecision, l.Detail)
		}
	}
	return b.String()
}
