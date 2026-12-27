package cli

import (
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"

	"github.com/spf13/cobra"
)

func writeJSON(w io.Writer, v any) error {
	enc := json.NewEncoder(w)
	enc.SetIndent("", "  ")
	return enc.Encode(v)
}

func newProjectCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "project", Short: "Manage registered Git projects"}

	var name, repoPath, branch string
	add := &cobra.Command{
		Use:   "add",
		Short: "Register a local Git repository",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			abs, err := filepath.Abs(repoPath)
			if err != nil {
				return err
			}
			if name == "" {
				name = filepath.Base(abs)
			}
			payload := map[string]string{
				"name":      name,
				"repo_path": abs,
			}
			if branch != "" {
				payload["default_branch"] = branch
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/projects", payload, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, fmt.Sprintf("Registered project %s (%s)", out["name"], out["id"]))
		},
	}
	add.Flags().StringVar(&name, "name", "", "Project display name")
	add.Flags().StringVar(&repoPath, "path", ".", "Path to local Git repository")
	add.Flags().StringVar(&branch, "branch", "", "Default Git branch (auto-detected if omitted)")

	list := &cobra.Command{
		Use:   "list",
		Short: "List registered projects",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/projects", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, fmt.Sprintf("%d project(s)", len(out)))
		},
	}

	status := &cobra.Command{
		Use:   "status [project-id]",
		Short: "Inspect Git and stack status for a project",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/projects/"+url.PathEscape(args[0])+"/status", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	del := &cobra.Command{
		Use:   "delete [project-id]",
		Short: "Unregister a project",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			if err := c.DoJSON(cmd.Context(), http.MethodDelete, "/api/v1/projects/"+url.PathEscape(args[0]), nil, nil); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, map[string]string{"deleted": args[0]}, "Deleted "+args[0])
		},
	}

	cmd.AddCommand(add, list, status, del)
	return cmd
}

func newAgentsCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "agents", Short: "Inspect and detect agent adapters"}
	list := &cobra.Command{
		Use:   "list",
		Short: "List registered agents",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/agents", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	detect := &cobra.Command{
		Use:   "detect",
		Short: "Run read-only detection across all agent adapters",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/agents/detect", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	health := &cobra.Command{
		Use:   "health [agent-id]",
		Short: "Check health of an agent adapter",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/agents/"+url.PathEscape(args[0])+"/health", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	cmd.AddCommand(list, detect, health)
	return cmd
}

func newCapabilitiesCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "capabilities", Short: "Inspect and manage discovered capabilities"}
	var projectID string
	list := &cobra.Command{
		Use:   "list",
		Short: "List discovered capabilities",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			path := "/api/v1/capabilities"
			if projectID != "" {
				path += "?project_id=" + url.QueryEscape(projectID)
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, path, nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	list.Flags().StringVar(&projectID, "project", "", "Filter by project ID")

	scan := &cobra.Command{
		Use:   "scan [project-id]",
		Short: "Discover capabilities across the 5 ecosystems",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/discovery/scan", map[string]string{"project_id": args[0]}, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	var status, note string
	trust := &cobra.Command{
		Use:   "trust [capability-id]",
		Short: "Approve, block, or quarantine a capability",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/capabilities/"+url.PathEscape(args[0])+"/trust", map[string]string{
				"trust_status": status, "note": note,
			}, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	trust.Flags().StringVar(&status, "status", "trusted", "New trust status: trusted|blocked|quarantined")
	trust.Flags().StringVar(&note, "note", "", "Audit note")

	cmd.AddCommand(list, scan, trust)
	return cmd
}

func newTaskCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "task", Short: "Create and inspect orchestration tasks"}
	var projectID, title, prompt, agentID string
	create := &cobra.Command{
		Use:   "create",
		Short: "Create a task",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/tasks", map[string]string{
				"project_id": projectID, "title": title, "prompt": prompt, "assigned_agent_id": agentID,
			}, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	create.Flags().StringVar(&projectID, "project", "", "Project ID")
	create.Flags().StringVar(&title, "title", "", "Task title")
	create.Flags().StringVar(&prompt, "prompt", "", "Task prompt")
	create.Flags().StringVar(&agentID, "agent", "mock", "Assigned agent ID")

	list := &cobra.Command{
		Use:   "list",
		Short: "List tasks",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/tasks", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	var runAgent string
	var runAllowDirty bool
	runCmd := &cobra.Command{
		Use:   "run [task-id]",
		Short: "Execute a task in an isolated worktree",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			body := map[string]any{
				"agent_id":              runAgent,
				"allow_dirty_from_head": runAllowDirty,
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/tasks/"+url.PathEscape(args[0])+"/run", body, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	runCmd.Flags().StringVar(&runAgent, "agent", "", "Override agent ID")
	runCmd.Flags().BoolVar(&runAllowDirty, "allow-dirty", false, "Allow creating worktree from dirty HEAD")

	cmd.AddCommand(create, list, runCmd)
	return cmd
}

func newWorkflowCommand(opts *GlobalOpts) *cobra.Command {
	cmd := &cobra.Command{Use: "workflow", Short: "Validate and run workflows"}
	var projectID, name, filePath string
	create := &cobra.Command{
		Use:   "create",
		Short: "Create a workflow from a YAML file",
		RunE: func(cmd *cobra.Command, _ []string) error {
			if strings.TrimSpace(filePath) == "" {
				return fmt.Errorf("--file is required")
			}
			raw, err := os.ReadFile(filepath.Clean(filePath)) //nolint:gosec // User-supplied workflow YAML path.
			if err != nil {
				return err
			}
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/workflows", map[string]string{
				"project_id": projectID, "name": name, "definition_yaml": string(raw),
			}, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	create.Flags().StringVar(&projectID, "project", "", "Project ID")
	create.Flags().StringVar(&name, "name", "", "Workflow name")
	create.Flags().StringVar(&filePath, "file", "", "Path to workflow YAML file")
	_ = create.MarkFlagRequired("file")

	list := &cobra.Command{
		Use:   "list",
		Short: "List workflows",
		RunE: func(cmd *cobra.Command, _ []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out []map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodGet, "/api/v1/workflows", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	validate := &cobra.Command{
		Use:   "validate [workflow-id]",
		Short: "Validate a workflow against the Core DAG validator",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			c, err := opts.client()
			if err != nil {
				return err
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/workflows/"+url.PathEscape(args[0])+"/validate", nil, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}

	var vars []string
	run := &cobra.Command{
		Use:   "run [workflow-id]",
		Short: "Execute a workflow on the daemon",
		Args:  cobra.ExactArgs(1),
		RunE: func(cmd *cobra.Command, args []string) error {
			variables := map[string]string{}
			for _, raw := range vars {
				k, v, ok := strings.Cut(raw, "=")
				if !ok || strings.TrimSpace(k) == "" {
					return fmt.Errorf("invalid --var %q: expected key=value", raw)
				}
				variables[strings.TrimSpace(k)] = v
			}
			c, err := opts.client()
			if err != nil {
				return err
			}
			body := map[string]any{}
			if len(variables) > 0 {
				body["variables"] = variables
			}
			var out map[string]any
			if err := c.DoJSON(cmd.Context(), http.MethodPost, "/api/v1/workflows/"+url.PathEscape(args[0])+"/run", body, &out); err != nil {
				return err
			}
			return printResult(cmd, opts.JSON, out, "")
		},
	}
	run.Flags().StringArrayVar(&vars, "var", nil, "Workflow variable in key=value format")

	cmd.AddCommand(create, list, validate, run)
	return cmd
}
