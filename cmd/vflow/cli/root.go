package cli

import (
	"fmt"
	"strings"

	"github.com/spf13/cobra"

	"github.com/victorcarrillodev/v-flow/internal/client"
)

// BuildInfo carries build-time version metadata injected via ldflags.
type BuildInfo struct {
	Version   string
	Commit    string
	BuildDate string
}

// GlobalOpts holds shared CLI flags connecting subcommands to the local daemon.
type GlobalOpts struct {
	Addr  string
	Token string
	JSON  bool
}

func (g *GlobalOpts) client() (*client.Client, error) {
	return client.NewFromEnv(g.Addr, g.Token)
}

// NewRootCommand builds the root `vflow` Cobra command and all top-level subcommands.
func NewRootCommand(info BuildInfo) *cobra.Command {
	if info.Version == "" {
		info.Version = "0.1.0-dev"
	}
	opts := &GlobalOpts{}

	root := &cobra.Command{
		Use:           "vflow",
		Short:         "Local-first multimodal AI agent orchestrator",
		Long:          "V-Flow orchestrates development agents, governs capabilities, isolates work in Git worktrees, and verifies results before integration.",
		Version:       fmt.Sprintf("%s (commit=%s, built=%s)", info.Version, info.Commit, info.BuildDate),
		SilenceUsage:  true,
		SilenceErrors: false,
	}

	root.SetVersionTemplate("vflow {{.Version}}\n")
	root.PersistentFlags().StringVar(&opts.Addr, "addr", "", "Daemon address (default 127.0.0.1:47890)")
	root.PersistentFlags().StringVar(&opts.Token, "token", "", "Daemon bearer token override")
	root.PersistentFlags().BoolVar(&opts.JSON, "json", false, "Output raw JSON")

	root.AddCommand(
		newDaemonCommand(info.Version),
		newProjectCommand(opts),
		newAgentsCommand(opts),
		newCapabilitiesCommand(opts),
		newTaskCommand(opts),
		newRunCommand(opts),
		newWorkflowCommand(opts),
		newExecutionCommand(opts),
		newApprovalCommand(opts),
		newAuditCommand(opts),
		newWebCommand(opts),
		newTUICommand(opts),
	)

	return root
}

func printResult(cmd *cobra.Command, asJSON bool, data any, summary string) error {
	if asJSON {
		return writeJSON(cmd.OutOrStdout(), data)
	}
	if summary != "" {
		_, err := fmt.Fprintln(cmd.OutOrStdout(), strings.TrimRight(summary, "\n"))
		return err
	}
	return writeJSON(cmd.OutOrStdout(), data)
}
