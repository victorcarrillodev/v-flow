package tui

import (
	"context"
	"strings"
	"testing"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestTUIModel_NavigationI18nFilterAndEvents(t *testing.T) {
	m := NewModel(context.Background(), nil)
	updated, _ := m.Update(snapshotMsg{
		Projects:     []domain.Project{{ID: "p1", Name: "v-flow", RepoPath: "/repo", DefaultBranch: "main"}},
		Approvals:    []domain.Approval{{ID: "a1", GateType: domain.GateIntegration, Status: domain.ApprovalPending, Reason: "merge feature"}},
		Capabilities: []domain.Capability{{ID: "c1", Name: "demo", Category: "skill", Ecosystem: "vflow", TrustStatus: domain.TrustQuarantined, ContentSHA256: "abc123"}},
	})
	m = updated.(Model)

	view := m.View()
	if !strings.Contains(view, "1 pending approvals") || !strings.Contains(view, "v-flow") {
		t.Fatalf("unexpected initial view:\n%s", view)
	}

	// Switch to Approvals tab via "3".
	updated, _ = m.Update(tea.KeyMsg{Type: tea.KeyRunes, Runes: []rune{'3'}})
	m = updated.(Model)
	if m.tab != TabApprovals || !strings.Contains(m.View(), "merge feature") {
		t.Fatalf("expected Approvals tab view, got:\n%s", m.View())
	}

	// Toggle ES language via "L".
	updated, _ = m.Update(tea.KeyMsg{Type: tea.KeyRunes, Runes: []rune{'L'}})
	m = updated.(Model)
	if !strings.Contains(m.View(), "Centro de Control TUI") {
		t.Fatalf("expected Spanish title after L toggle, got:\n%s", m.View())
	}

	// Ingest live event on Tasks tab.
	updated, _ = m.Update(tea.KeyMsg{Type: tea.KeyRunes, Runes: []rune{'2'}})
	m = updated.(Model)
	updated, _ = m.Update(eventMsg{Seq: 7, Type: "task.started", Actor: "system"})
	m = updated.(Model)
	if !strings.Contains(m.View(), "#7 task.started") {
		t.Fatalf("expected live event in Tasks detail pane, got:\n%s", m.View())
	}
}
