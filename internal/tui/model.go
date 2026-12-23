package tui

import (
	"context"
	"fmt"
	"net/http"
	"net/url"
	"strings"

	tea "github.com/charmbracelet/bubbletea"

	"github.com/victorcarrillodev/v-flow/internal/client"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Tab indexes matching 1..6 keyboard shortcuts.
const (
	TabProjects = iota
	TabTasks
	TabApprovals
	TabAgents
	TabCapabilities
	TabAudit
)

// Snapshot holds data loaded from the V-Flow daemon REST API.
type Snapshot struct {
	Projects     []domain.Project
	Tasks        []domain.Task
	Approvals    []domain.Approval
	Agents       []domain.Agent
	Capabilities []domain.Capability
	AuditLogs    []domain.AuditLog
	Err          error
}

type snapshotMsg Snapshot
type eventMsg domain.Event
type statusMsg string

// Model is the Bubble Tea operational TUI model (lazygit/k9s style).
type Model struct {
	ctx        context.Context
	client     *client.Client
	locale     Locale
	tab        int
	focusRight bool
	cursor     int
	width      int
	height     int
	filtering  bool
	filter     string
	showHelp   bool
	statusText string

	projects     []domain.Project
	tasks        []domain.Task
	approvals    []domain.Approval
	agents       []domain.Agent
	capabilities []domain.Capability
	auditLogs    []domain.AuditLog
	liveEvents   []domain.Event
	lastSeq      int64
}

// NewModel constructs a TUI Model connected to client c.
func NewModel(ctx context.Context, c *client.Client) Model {
	return Model{
		ctx:    ctx,
		client: c,
		locale: LocaleEN,
		tab:    TabProjects,
		width:  100,
		height: 30,
	}
}

// Run starts the interactive Bubble Tea program.
func Run(ctx context.Context, c *client.Client) error {
	p := tea.NewProgram(NewModel(ctx, c), tea.WithAltScreen())
	_, err := p.Run()
	return err
}

func (m Model) Init() tea.Cmd {
	if m.client == nil {
		return nil
	}
	return m.fetchSnapshotCmd()
}

func (m Model) Update(msg tea.Msg) (tea.Model, tea.Cmd) {
	switch msg := msg.(type) {
	case tea.WindowSizeMsg:
		m.width = msg.Width
		m.height = msg.Height
		return m, nil

	case snapshotMsg:
		if msg.Err != nil {
			m.statusText = "Error: " + msg.Err.Error()
			return m, nil
		}
		m.projects = msg.Projects
		m.tasks = msg.Tasks
		m.approvals = msg.Approvals
		m.agents = msg.Agents
		m.capabilities = msg.Capabilities
		m.auditLogs = msg.AuditLogs
		m.clampCursor()
		return m, nil

	case eventMsg:
		evt := domain.Event(msg)
		if evt.Seq > m.lastSeq {
			m.lastSeq = evt.Seq
		}
		m.liveEvents = append([]domain.Event{evt}, m.liveEvents...)
		if len(m.liveEvents) > 30 {
			m.liveEvents = m.liveEvents[:30]
		}
		return m, nil

	case statusMsg:
		m.statusText = string(msg)
		return m, m.fetchSnapshotCmd()

	case tea.KeyMsg:
		return m.handleKey(msg)
	}
	return m, nil
}

func (m Model) handleKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	key := msg.String()
	if m.filtering {
		switch key {
		case "esc", "enter":
			m.filtering = false
			m.clampCursor()
		case "backspace":
			if len(m.filter) > 0 {
				m.filter = m.filter[:len(m.filter)-1]
			}
		default:
			if len(key) == 1 {
				m.filter += key
			}
		}
		return m, nil
	}

	switch key {
	case "q", "ctrl+c":
		return m, tea.Quit
	case "1", "2", "3", "4", "5", "6":
		m.tab = int(key[0] - '1')
		m.cursor = 0
		return m, nil
	case "h", "left":
		if m.tab > 0 {
			m.tab--
			m.cursor = 0
		}
	case "l", "right":
		if m.tab < TabAudit {
			m.tab++
			m.cursor = 0
		}
	case "j", "down":
		m.cursor++
		m.clampCursor()
	case "k", "up":
		if m.cursor > 0 {
			m.cursor--
		}
	case "tab", "shift+tab":
		m.focusRight = !m.focusRight
	case "/":
		m.filtering = true
	case "?":
		m.showHelp = !m.showHelp
	case "L":
		if m.locale == LocaleEN {
			m.locale = LocaleES
		} else {
			m.locale = LocaleEN
		}
	case "r":
		return m, m.fetchSnapshotCmd()
	case "a":
		return m, m.decideSelectedApprovalCmd("approved")
	case "x":
		return m, m.decideSelectedApprovalCmd("rejected")
	case "t":
		return m, m.trustSelectedCapabilityCmd()
	case "d":
		return m, m.scanSelectedProjectCmd()
	case "D":
		return m, m.detectAgentsCmd()
	}
	return m, nil
}

func (m *Model) clampCursor() {
	n := len(m.currentItems())
	if n == 0 {
		m.cursor = 0
		return
	}
	if m.cursor >= n {
		m.cursor = n - 1
	}
}

func (m Model) pendingApprovalCount() int {
	count := 0
	for _, a := range m.approvals {
		if a.Status == domain.ApprovalPending {
			count++
		}
	}
	return count
}

func (m Model) fetchSnapshotCmd() tea.Cmd {
	if m.client == nil {
		return nil
	}
	return func() tea.Msg {
		var s Snapshot
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/projects", nil, &s.Projects)
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/tasks", nil, &s.Tasks)
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/approvals", nil, &s.Approvals)
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/agents", nil, &s.Agents)
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/capabilities", nil, &s.Capabilities)
		_ = m.client.DoJSON(m.ctx, http.MethodGet, "/api/v1/audit?limit=50", nil, &s.AuditLogs)
		return snapshotMsg(s)
	}
}

func (m Model) decideSelectedApprovalCmd(decision string) tea.Cmd {
	if m.client == nil || m.tab != TabApprovals || len(m.approvals) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(m.approvals) {
		return nil
	}
	id := m.approvals[idx].ID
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
	if m.client == nil || m.tab != TabCapabilities || len(m.capabilities) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(m.capabilities) {
		return nil
	}
	id := m.capabilities[idx].ID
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
	if m.client == nil || m.tab != TabProjects || len(m.projects) == 0 {
		return nil
	}
	idx := m.cursor
	if idx >= len(m.projects) {
		return nil
	}
	id := m.projects[idx].ID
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
