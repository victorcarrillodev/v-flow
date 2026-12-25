package tui

import (
	"context"
	"time"
	"unicode/utf8"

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
	if c != nil {
		wsCtx, cancel := context.WithCancel(ctx)
		defer cancel()
		go func() {
			ch := make(chan domain.Event, 64)
			go func() {
				defer close(ch)
				var lastSeq int64
				for wsCtx.Err() == nil {
					_ = c.StreamEvents(wsCtx, lastSeq, ch)
					if wsCtx.Err() != nil {
						return
					}
					select {
					case <-wsCtx.Done():
						return
					case <-time.After(time.Second):
					}
				}
			}()
			for {
				select {
				case <-wsCtx.Done():
					return
				case evt, ok := <-ch:
					if !ok {
						return
					}
					p.Send(eventMsg(evt))
				}
			}
		}()
	}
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
		switch msg.Type {
		case tea.KeyEsc, tea.KeyEnter:
			m.filtering = false
			m.clampCursor()
		case tea.KeyBackspace:
			if len(m.filter) > 0 {
				_, size := utf8.DecodeLastRuneInString(m.filter)
				m.filter = m.filter[:len(m.filter)-size]
			}
		case tea.KeyRunes:
			m.filter += string(msg.Runes)
		case tea.KeySpace:
			m.filter += " "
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
