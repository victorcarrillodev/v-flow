package tui

import "github.com/charmbracelet/lipgloss"

var (
	colorBg      = lipgloss.Color("#0B0D10")
	colorPanel   = lipgloss.Color("#11151B")
	colorBorder  = lipgloss.Color("#262D38")
	colorText    = lipgloss.Color("#E5E9F0")
	colorMuted   = lipgloss.Color("#8B95A5")
	colorCyan    = lipgloss.Color("#38BDF8") // running
	colorViolet  = lipgloss.Color("#A78BFA") // verifying
	colorAmber   = lipgloss.Color("#F59E0B") // needs_approval
	colorEmerald = lipgloss.Color("#10B981") // succeeded / trusted
	colorCrimson = lipgloss.Color("#EF4444") // failed / quarantined
	colorOrange  = lipgloss.Color("#FB923C") // interrupted / blocked

	headerStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorText).
			Background(colorPanel).
			Padding(0, 1)

	tabActiveStyle = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorCyan).
			Padding(0, 1)

	tabInactiveStyle = lipgloss.NewStyle().
				Foreground(colorMuted).
				Padding(0, 1)

	paneStyle = lipgloss.NewStyle().
			Border(lipgloss.RoundedBorder()).
			BorderForeground(colorBorder).
			Padding(0, 1)

	paneFocusedStyle = lipgloss.NewStyle().
				Border(lipgloss.RoundedBorder()).
				BorderForeground(colorCyan).
				Padding(0, 1)

	selectedRowStyle = lipgloss.NewStyle().
				Bold(true).
				Foreground(colorBg).
				Background(colorCyan)

	badgeAmber = lipgloss.NewStyle().
			Bold(true).
			Foreground(colorBg).
			Background(colorAmber).
			Padding(0, 1)

	footerStyle = lipgloss.NewStyle().
			Foreground(colorMuted).
			Padding(0, 1)
)

func statusStyle(status string) lipgloss.Style {
	switch status {
	case "running":
		return lipgloss.NewStyle().Foreground(colorCyan).Bold(true)
	case "verifying":
		return lipgloss.NewStyle().Foreground(colorViolet).Bold(true)
	case "needs_approval", "pending":
		return lipgloss.NewStyle().Foreground(colorAmber).Bold(true)
	case "succeeded", "trusted", "approved":
		return lipgloss.NewStyle().Foreground(colorEmerald).Bold(true)
	case "failed", "quarantined", "rejected":
		return lipgloss.NewStyle().Foreground(colorCrimson).Bold(true)
	case "interrupted", "blocked", "paused":
		return lipgloss.NewStyle().Foreground(colorOrange).Bold(true)
	default:
		return lipgloss.NewStyle().Foreground(colorMuted)
	}
}
