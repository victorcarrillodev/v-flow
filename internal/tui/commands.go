package tui

import (
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"sync"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func (m Model) filteredProjects() []domain.Project {
	out := make([]domain.Project, 0, len(m.projects))
	for _, p := range m.projects {
		if matchesFilter(m.filter, p.Name, p.RepoPath) {
			out = append(out, p)
		}
	}
	return out
}

func (m Model) filteredTasks() []domain.Task {
	out := make([]domain.Task, 0, len(m.tasks))
	for _, t := range m.tasks {
		if matchesFilter(m.filter, t.Title, t.Key, string(t.Status)) {
			out = append(out, t)
		}
	}
	return out
}

func (m Model) filteredApprovals() []domain.Approval {
	out := make([]domain.Approval, 0, len(m.approvals))
	for _, a := range m.approvals {
		if matchesFilter(m.filter, a.Reason, string(a.GateType), string(a.Status)) {
			out = append(out, a)
		}
	}
	return out
}

func (m Model) filteredAgents() []domain.Agent {
	out := make([]domain.Agent, 0, len(m.agents))
	for _, a := range m.agents {
		if matchesFilter(m.filter, a.ID, a.Name, a.Version) {
			out = append(out, a)
		}
	}
	return out
}

func (m Model) filteredCapabilities() []domain.Capability {
	out := make([]domain.Capability, 0, len(m.capabilities))
	for _, c := range m.capabilities {
		if matchesFilter(m.filter, c.Name, c.Category, c.Ecosystem, string(c.TrustStatus)) {
			out = append(out, c)
		}
	}
	return out
}

func (m Model) filteredAuditLogs() []domain.AuditLog {
	out := make([]domain.AuditLog, 0, len(m.auditLogs))
	for _, l := range m.auditLogs {
		if matchesFilter(m.filter, l.Actor, l.Resource, l.Action, l.Result) {
			out = append(out, l)
		}
	}
	return out
}

func (m Model) fetchSnapshotCmd() tea.Cmd {
	if m.client == nil {
		return nil
	}
	return func() tea.Msg {
		var (
			s  Snapshot
			mu sync.Mutex
			wg sync.WaitGroup
		)
		checks := []func() error{
			func() error {
				var out []domain.Project
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/projects", nil, &out)
				if err == nil {
					mu.Lock()
					s.Projects = out
					mu.Unlock()
				}
				return err
			},
			func() error {
				var out []domain.Task
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/tasks", nil, &out)
				if err == nil {
					mu.Lock()
					s.Tasks = out
					mu.Unlock()
				}
				return err
			},
			func() error {
				var out []domain.Approval
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/approvals", nil, &out)
				if err == nil {
					mu.Lock()
					s.Approvals = out
					mu.Unlock()
				}
				return err
			},
			func() error {
				var out []domain.Agent
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/agents", nil, &out)
				if err == nil {
					mu.Lock()
					s.Agents = out
					mu.Unlock()
				}
				return err
			},
			func() error {
				var out []domain.Capability
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/capabilities", nil, &out)
				if err == nil {
					mu.Lock()
					s.Capabilities = out
					mu.Unlock()
				}
				return err
			},
			func() error {
				var out []domain.AuditLog
				err := m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/audit?limit=50", nil, &out)
				if err == nil {
					mu.Lock()
					s.AuditLogs = out
					mu.Unlock()
				}
				return err
			},
		}
		for _, fn := range checks {
			wg.Add(1)
			go func(f func() error) {
				defer wg.Done()
				if err := f(); err != nil {
					mu.Lock()
					if s.Err == nil {
						s.Err = err
					}
					mu.Unlock()
				}
			}(fn)
		}
		wg.Wait()
		return snapshotMsg(s)
	}
}

func (m Model) decideSelectedApprovalCmd(decision string) tea.Cmd {
	filtered := m.filteredApprovals()
	if m.client == nil || m.tab != TabApprovals || len(filtered) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(filtered) {
		return nil
	}
	id := filtered[idx].ID
	msgKey := "approved_msg"
	if decision == "rejected" {
		msgKey = "rejected_msg"
	}
	return func() tea.Msg {
		if err := m.client.DoJSON(m.ctx, http.MethodPost, "/api/v1/approvals/"+url.PathEscape(id)+"/decide", map[string]string{
			"decision": decision, "actor": "tui:local",
		}, nil); err != nil {
			return statusMsg("Error: " + err.Error())
		}
		return statusMsg(fmt.Sprintf("%s (%s)", tr(m.locale, msgKey), id))
	}
}

func (m Model) trustSelectedCapabilityCmd() tea.Cmd {
	filtered := m.filteredCapabilities()
	if m.client == nil || m.tab != TabCapabilities || len(filtered) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(filtered) {
		return nil
	}
	id := filtered[idx].ID
	return func() tea.Msg {
		if err := m.client.DoJSON(m.ctx, http.MethodPost, "/api/v1/capabilities/"+url.PathEscape(id)+"/trust", map[string]string{
			"trust_status": "trusted", "actor": "tui:local",
		}, nil); err != nil {
			return statusMsg("Error: " + err.Error())
		}
		return statusMsg(tr(m.locale, "trusted_msg") + " (" + id + ")")
	}
}

func (m Model) scanSelectedProjectCmd() tea.Cmd {
	filtered := m.filteredProjects()
	if m.client == nil || m.tab != TabProjects || len(filtered) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(filtered) {
		return nil
	}
	id := filtered[idx].ID
	return func() tea.Msg {
		if err := m.client.DoJSON(m.ctx, http.MethodPost, "/api/v1/discovery/scan", map[string]string{"project_id": id}, nil); err != nil {
			return statusMsg("Error: " + err.Error())
		}
		return statusMsg(tr(m.locale, "scanned_msg"))
	}
}

func (m Model) detectAgentsCmd() tea.Cmd {
	if m.client == nil || m.tab != TabAgents {
		return nil
	}
	return func() tea.Msg {
		if err := m.client.DoJSON(m.ctx, http.MethodPost, "/api/v1/agents/detect", nil, nil); err != nil {
			return statusMsg("Error: " + err.Error())
		}
		return statusMsg(tr(m.locale, "detected_msg"))
	}
}

func matchesFilter(filter string, fields ...string) bool {
	if filter == "" {
		return true
	}
	needle := strings.ToLower(filter)
	for _, f := range fields {
		if strings.Contains(strings.ToLower(f), needle) {
			return true
		}
	}
	return false
}
