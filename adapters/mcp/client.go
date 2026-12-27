package mcp

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"syscall"
	"time"

	"github.com/victorcarrillodev/v-flow/adapters/agents/clibase"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

const maxResponseBytes = 1 << 20 // 1 MiB safety limit

// ServerConfig describes an MCP server invoked on-demand via stdio.
type ServerConfig struct {
	Name      string
	Binary    string
	Args      []string
	Allowlist map[string]bool
	Timeout   time.Duration
}

// ToolMeta describes a tool advertised by an MCP server.
type ToolMeta struct {
	Name            string `json:"name"`
	Description     string `json:"description"`
	RequiresWrite   bool   `json:"requires_write,omitempty"`
	RequiresNetwork bool   `json:"requires_network,omitempty"`
}

// ToolResult wraps MCP tool output tagged strictly as untrusted_context (P5).
type ToolResult struct {
	ToolName   string `json:"tool_name"`
	TrustLabel string `json:"trust_label"`
	Content    string `json:"content"`
}

// Client connects to MCP servers on demand and enforces allowlists and policy gates.
type Client struct {
	policy *policy.Engine
}

// NewClient constructs an MCP Client governed by pol.
func NewClient(pol *policy.Engine) *Client {
	return &Client{policy: pol}
}

type rpcRequest struct {
	JSONRPC string `json:"jsonrpc"`
	ID      int    `json:"id"`
	Method  string `json:"method"`
	Params  any    `json:"params,omitempty"`
}

type rpcResponse struct {
	JSONRPC string          `json:"jsonrpc"`
	ID      int             `json:"id"`
	Result  json.RawMessage `json:"result,omitempty"`
	Error   *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error,omitempty"`
}

// ListTools queries tools/list on-demand from a stdio MCP server.
func (c *Client) ListTools(ctx context.Context, cfg ServerConfig) ([]ToolMeta, error) {
	raw, err := c.callStdio(ctx, cfg, "tools/list", nil)
	if err != nil {
		return nil, err
	}
	var payload struct {
		Tools []ToolMeta `json:"tools"`
	}
	if err := json.Unmarshal(raw, &payload); err != nil {
		return nil, fmt.Errorf("decode tools/list: %w", err)
	}
	return payload.Tools, nil
}

// InvokeTool enforces allowlist + PolicyEngine approval gate for write/network tools
// and tags all output as untrusted_context.
func (c *Client) InvokeTool(ctx context.Context, cfg ServerConfig, tool ToolMeta, args map[string]any) (ToolResult, error) {
	if len(cfg.Allowlist) > 0 && !cfg.Allowlist[tool.Name] {
		return ToolResult{}, fmt.Errorf("%w: mcp tool %q is not in allowlist", domain.ErrUnauthorized, tool.Name)
	}

	if c.policy != nil {
		dec := c.policy.Evaluate(policy.Request{
			Action:          "mcp_invoke",
			TrustStatus:     domain.TrustTrusted,
			RequiresWrite:   tool.RequiresWrite,
			RequiresNetwork: tool.RequiresNetwork,
		})
		if dec.NeedsApproval {
			return ToolResult{}, fmt.Errorf("%w: %s", domain.ErrApprovalRequired, dec.Reason)
		}
		if !dec.Allowed {
			return ToolResult{}, fmt.Errorf("%w: %s", domain.ErrUnauthorized, dec.Reason)
		}
	}

	raw, err := c.callStdio(ctx, cfg, "tools/call", map[string]any{"name": tool.Name, "arguments": args})
	if err != nil {
		return ToolResult{}, err
	}
	return ToolResult{
		ToolName:   tool.Name,
		TrustLabel: "untrusted_context",
		Content:    string(raw),
	}, nil
}

func (c *Client) callStdio(ctx context.Context, cfg ServerConfig, method string, params any) (json.RawMessage, error) {
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 10 * time.Second
	}
	callCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	reqBytes, err := json.Marshal(rpcRequest{JSONRPC: "2.0", ID: 1, Method: method, Params: params})
	if err != nil {
		return nil, err
	}

	cmd := exec.CommandContext(callCtx, cfg.Binary, cfg.Args...) //nolint:gosec // Configured MCP stdio server binary.
	cmd.Env = clibase.FilterEnv(os.Environ(), nil, nil)
	cmd.Stdin = bytes.NewReader(append(reqBytes, '\n'))
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		if cmd.Process == nil {
			return nil
		}
		return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
	}
	cmd.WaitDelay = 2 * time.Second

	stdoutPipe, err := cmd.StdoutPipe()
	if err != nil {
		return nil, fmt.Errorf("mcp %s stdout pipe: %w", method, err)
	}
	var stderr bytes.Buffer
	cmd.Stderr = &stderr
	if err := cmd.Start(); err != nil {
		return nil, fmt.Errorf("mcp %s start failed: %w", method, err)
	}
	rawOut, readErr := io.ReadAll(io.LimitReader(stdoutPipe, maxResponseBytes+1))
	waitErr := cmd.Wait()
	if readErr != nil {
		return nil, fmt.Errorf("mcp %s read failed: %w", method, readErr)
	}
	if len(rawOut) > maxResponseBytes {
		return nil, fmt.Errorf("%w: mcp response exceeded %d bytes", domain.ErrValidation, maxResponseBytes)
	}
	if waitErr != nil {
		return nil, fmt.Errorf("mcp %s failed: %w (%s)", method, waitErr, stderr.String())
	}

	scanner := bufio.NewScanner(bytes.NewReader(rawOut))
	scanner.Buffer(make([]byte, 0, 64*1024), maxResponseBytes)
	if !scanner.Scan() {
		return nil, fmt.Errorf("mcp %s returned empty response", method)
	}
	var resp rpcResponse
	if err := json.Unmarshal(scanner.Bytes(), &resp); err != nil {
		return nil, fmt.Errorf("parse mcp response: %w", err)
	}
	if resp.Error != nil {
		return nil, fmt.Errorf("mcp error %d: %s", resp.Error.Code, resp.Error.Message)
	}
	return resp.Result, nil
}
