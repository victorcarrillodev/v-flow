package tui

import (
	"context"
	"strings"
	"sync"
	"sync/atomic"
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
type statusMsg struct {
	text  string
	isErr bool
}
type wsStatusMsg string
type refreshTickMsg int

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
	statusErr  bool
	wsStatus   string
	refreshSeq int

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
	p := tea.NewProgram(NewModel(ctx, c), tea.WithAltScreen(), tea.WithContext(ctx))
	var wg sync.WaitGroup
	var wsCancel context.CancelFunc
	if c != nil {
		var wsCtx context.Context
		wsCtx, wsCancel = context.WithCancel(ctx)
		ch := make(chan domain.Event, 64)
		var lastSeq atomic.Int64

		wg.Add(2)
		go func() {
			defer wg.Done()
			defer close(ch)
			backoff := time.Second
			for wsCtx.Err() == nil {
				err := c.StreamEvents(wsCtx, lastSeq.Load(), ch)
				if wsCtx.Err() != nil {
					return
				}
				if err != nil {
					p.Send(wsStatusMsg("WS reconnecting: " + err.Error()))
				}
				select {
				case <-wsCtx.Done():
					return
				case <-time.After(backoff):
				}
				if backoff < 15*time.Second {
					backoff = min(backoff*2, 15*time.Second)
				}
			}
		}()
		go func() {
			defer wg.Done()
			for {
				select {
				case <-wsCtx.Done():
					return
				case evt, ok := <-ch:
					if !ok {
						return
					}
					for {
						cur := lastSeq.Load()
						if evt.Seq <= cur || lastSeq.CompareAndSwap(cur, evt.Seq) {
							break
						}
					}
					p.Send(eventMsg(evt))
				}
			}
		}()
	}
	_, err := p.Run()
	if wsCancel != nil {
		wsCancel()
	}
	wg.Wait()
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
		if msg.Projects != nil {
			m.projects = msg.Projects
		}
		if msg.Tasks != nil {
			m.tasks = msg.Tasks
		}
		if msg.Approvals != nil {
			m.approvals = msg.Approvals
		}
		if msg.Agents != nil {
			m.agents = msg.Agents
		}
		if msg.Capabilities != nil {
			m.capabilities = msg.Capabilities
		}
		if msg.AuditLogs != nil {
			m.auditLogs = msg.AuditLogs
		}
		if msg.Err != nil {
			m.statusText = "Error: " + msg.Err.Error()
			m.statusErr = true
		} else if m.statusErr {
			m.statusText = ""
			m.statusErr = false
		}
		m.clampCursor()
		return m, nil

	case eventMsg:
		evt := domain.Event(msg)
		if evt.Seq > m.lastSeq {
			m.lastSeq = evt.Seq
		}
		m.wsStatus = ""
		m.liveEvents = append([]domain.Event{evt}, m.liveEvents...)
		if len(m.liveEvents) > 30 {
			m.liveEvents = m.liveEvents[:30]
		}
		if shouldRefreshOnEvent(evt.Type) {
			m.refreshSeq++
			seq := m.refreshSeq
			return m, tea.Tick(180*time.Millisecond, func(time.Time) tea.Msg {
				return refreshTickMsg(seq)
			})
		}
		return m, nil

	case refreshTickMsg:
		if int(msg) == m.refreshSeq {
			return m, m.fetchSnapshotCmd()
		}
		return m, nil

	case wsStatusMsg:
		m.wsStatus = string(msg)
		return m, nil

	case statusMsg:
		m.statusText = msg.text
		m.statusErr = msg.isErr
		if msg.isErr {
			return m, nil
		}
		return m, m.fetchSnapshotCmd()

	case tea.KeyMsg:
		return m.handleKey(msg)
	}
	return m, nil
}

func shouldRefreshOnEvent(evtType string) bool {
	for _, prefix := range []string{"approval.", "task.", "run.", "capability.", "project.", "agent."} {
		if strings.HasPrefix(evtType, prefix) {
			return true
		}
	}
	return false
}

func (m Model) handleKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	if m.filtering {
		return m.handleFilterKey(msg)
	}

	switch msg.String() {
	case "q", "ctrl+c":
		return m, tea.Quit
	case "1", "2", "3", "4", "5", "6":
		m.tab = int(msg.String()[0] - '1')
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

func (m Model) handleFilterKey(msg tea.KeyMsg) (tea.Model, tea.Cmd) {
	if msg.String() == "ctrl+c" {
		return m, tea.Quit
	}
	switch msg.Type {
	case tea.KeyEsc:
		m.filtering = false
		m.filter = ""
		m.clampCursor()
	case tea.KeyEnter:
		m.filtering = false
		m.clampCursor()
	case tea.KeyBackspace:
		if len(m.filter) > 0 {
			_, size := utf8.DecodeLastRuneInString(m.filter)
			m.filter = m.filter[:len(m.filter)-size]
			m.clampCursor()
		}
	case tea.KeyRunes:
		m.filter += string(msg.Runes)
		m.clampCursor()
	case tea.KeySpace:
		m.filter += " "
		m.clampCursor()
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
