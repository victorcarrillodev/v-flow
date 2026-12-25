package cli

import (
	"fmt"
	"net/http"
	"net/url"

	"github.com/spf13/cobra"
)

func newRunCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "run", Short: "Inspect, verify, cancel, and integrate task runs"}

	var taskID, execID string
	list := &cobra.Command{
		Use:   "list",
		Short: "List runs",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			q := url.Values{}
			if taskID != "" {
				q.Set("task_id", taskID)
			}
			if execID != "" {
				q.Set("execution_id", execID)
			}
			path := "/api/v1/runs"
			if qs := q.Encode(); qs != "" {
				path += "?" + qs
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, path, nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	list.Flags().StringVar(&taskID, "task", "", "Filter by task ID")
	list.Flags().StringVar(&execID, "execution", "", "Filter by execution ID")

	get := &cobra.Command{
		Use:   "get [run-id]",
		Short: "Get run details",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/runs/"+url.PathEscape(args[0]), nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	cancel := &cobra.Command{
		Use:   "cancel [run-id]",
		Short: "Cancel an active run",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/runs/"+url.PathEscape(args[0])+"/cancel", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	diff := &cobra.Command{
		Use:   "diff [run-id]",
		Short: "Capture and display run diff",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/runs/"+url.PathEscape(args[0])+"/diff", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	report := &cobra.Command{
		Use:   "report [run-id]",
		Short: "Get verification report for a run",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/runs/"+url.PathEscape(args[0])+"/report", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	verify := &cobra.Command{
		Use:   "verify [run-id]",
		Short: "Execute verification checks for a run",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/runs/"+url.PathEscape(args[0])+"/verify", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	var reqMode, reqTargetBranch, reqCommitMsg string
	reqIntegration := &cobra.Command{
		Use:   "request-integration [run-id]",
		Short: "Create a pending integration approval gate for a run",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			body := map[string]string{
				"mode":          reqMode,
				"target_branch": reqTargetBranch,
				"commit_msg":    reqCommitMsg,
				"actor":         "cli:local",
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/runs/"+url.PathEscape(args[0])+"/request-integration", body, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	reqIntegration.Flags().StringVar(&reqMode, "mode", "merge", "Integration mode: merge|cherry_pick|patch|pr_branch")
	reqIntegration.Flags().StringVar(&reqTargetBranch, "target-branch", "", "Target branch override")
	reqIntegration.Flags().StringVar(&reqCommitMsg, "message", "", "Optional commit message")

	var approvalID, mode, targetBranch, commitMsg string
	integrate := &cobra.Command{
		Use:   "integrate [run-id]",
		Short: "Integrate an approved run into the target branch",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			if approvalID == "" {
				return fmt.Errorf("--approval is required to integrate changes")
			}
			c, err := opts.client()
			if err != nil {
				return err
			}
			body := map[string]string{
				"approval_id":   approvalID,
				"mode":          mode,
				"target_branch": targetBranch,
				"commit_msg":    commitMsg,
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/runs/"+url.PathEscape(args[0])+"/integrate", body, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	integrate.Flags().StringVar(&approvalID, "approval", "", "Approved integration approval ID (required)")
	integrate.Flags().StringVar(&mode, "mode", "merge", "Integration mode: merge|cherry_pick|patch|pr_branch")
	integrate.Flags().StringVar(&targetBranch, "target-branch", "", "Target branch override")
	integrate.Flags().StringVar(&commitMsg, "message", "", "Optional commit message")

	cmd.AddCommand(list, get, cancel, diff, report, verify, reqIntegration, integrate)
	return cmd
}
