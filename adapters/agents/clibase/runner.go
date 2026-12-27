package clibase

import (
	"bufio"
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"os"
	"os/exec"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

const defaultGracePeriod = 2 * time.Second

// CommandSpec describes an isolated CLI subprocess invocation.
type CommandSpec struct {
	Binary       string
	Args         []string
	WorkDir      string
	EnvAllowlist []string
	ExtraEnv     map[string]string
	Stdin        string
	Timeout      time.Duration
	GracePeriod  time.Duration
}

// ProcessHandle controls a running CLI subprocess and streams normalized events.
type ProcessHandle struct {
	events   chan domain.AgentEvent
	cmd      *exec.Cmd
	cancel   context.CancelFunc
	grace    time.Duration
	done     chan struct{}
	result   domain.AgentRunResult
	waitErr  error
	stopOnce sync.Once
}

var baselineEnvKeys = map[string]bool{
	"PATH":    true,
	"HOME":    true,
	"USER":    true,
	"LOGNAME": true,
	"LANG":    true,
	"LC_ALL":  true,
	"TERM":    true,
	"TMPDIR":  true,
}

// FilterEnv returns a minimal environment containing only safe baseline variables,
// explicitly allowlisted keys, and extra overrides. Host secrets are dropped by default.
func FilterEnv(environ []string, allowlist []string, extra map[string]string) []string {
	allowed := make(map[string]bool, len(allowlist))
	for _, k := range allowlist {
		allowed[k] = true
	}

	merged := make(map[string]string)
	for _, kv := range environ {
		key, val, ok := strings.Cut(kv, "=")
		if !ok {
			continue
		}
		if baselineEnvKeys[key] || strings.HasPrefix(key, "XDG_") || allowed[key] {
			merged[key] = val
		}
	}
	for k, v := range extra {
		merged[k] = v
	}

	out := make([]string, 0, len(merged))
	for k, v := range merged {
		out = append(out, k+"="+v)
	}
	return out
}

// Start launches spec inside its own process group, streaming stdout/stderr line-by-line
// and enforcing timeouts with graceful SIGTERM followed by SIGKILL on the process group.
func Start(ctx context.Context, spec CommandSpec) (*ProcessHandle, error) {
	if spec.Binary == "" {
		return nil, fmt.Errorf("%w: empty binary path", domain.ErrValidation)
	}
	grace := spec.GracePeriod
	if grace <= 0 {
		grace = defaultGracePeriod
	}

	var (
		runCtx context.Context
		cancel context.CancelFunc
	)
	if spec.Timeout > 0 {
		runCtx, cancel = context.WithTimeout(ctx, spec.Timeout)
	} else {
		runCtx, cancel = context.WithCancel(ctx)
	}

	cmd := exec.CommandContext(runCtx, spec.Binary, spec.Args...)
	cmd.Dir = spec.WorkDir
	cmd.Env = FilterEnv(os.Environ(), spec.EnvAllowlist, spec.ExtraEnv)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	if spec.Stdin != "" {
		cmd.Stdin = bytes.NewBufferString(spec.Stdin)
	}

	stdout, err := cmd.StdoutPipe()
	if err != nil {
		cancel()
		return nil, fmt.Errorf("stdout pipe: %w", err)
	}
	stderr, err := cmd.StderrPipe()
	if err != nil {
		cancel()
		return nil, fmt.Errorf("stderr pipe: %w", err)
	}

	h := &ProcessHandle{
		events: make(chan domain.AgentEvent, 256),
		cmd:    cmd,
		cancel: cancel,
		grace:  grace,
		done:   make(chan struct{}),
	}
	cmd.Cancel = func() error {
		h.terminateGroup()
		return nil
	}
	cmd.WaitDelay = grace + time.Second

	if err := cmd.Start(); err != nil {
		cancel()
		if errors.Is(err, exec.ErrNotFound) || errors.Is(err, os.ErrNotExist) {
			return nil, fmt.Errorf("%w: binary %q not found", domain.ErrAgentUnavailable, spec.Binary)
		}
		return nil, fmt.Errorf("start %s: %w", spec.Binary, err)
	}

	go h.supervise(runCtx, stdout, stderr)
	return h, nil
}

func (h *ProcessHandle) Events() <-chan domain.AgentEvent {
	return h.events
}

func (h *ProcessHandle) Wait() (domain.AgentRunResult, error) {
	<-h.done
	return h.result, h.waitErr
}

func (h *ProcessHandle) Cancel(ctx context.Context) error {
	h.terminateGroup()
	select {
	case <-h.done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (h *ProcessHandle) supervise(runCtx context.Context, stdout, stderr io.ReadCloser) {
	defer close(h.done)
	defer close(h.events)
	defer h.cancel()

	var (
		mu       sync.Mutex
		wg       sync.WaitGroup
		lastLine string
		metrics  UsageMetrics
	)

	const maxLineBytes = 1024 * 1024

	readStream := func(r io.Reader, streamType string) {
		defer wg.Done()
		reader := bufio.NewReaderSize(r, 64*1024)
		for {
			var lineBuf bytes.Buffer
			truncated := false
			for {
				frag, isPrefix, err := reader.ReadLine()
				if len(frag) > 0 {
					if lineBuf.Len() < maxLineBytes {
						remain := maxLineBytes - lineBuf.Len()
						if len(frag) > remain {
							lineBuf.Write(frag[:remain])
							truncated = true
						} else {
							lineBuf.Write(frag)
						}
					} else {
						truncated = true
					}
				}
				if !isPrefix || err != nil {
					if lineBuf.Len() > 0 || err == nil {
						line := lineBuf.String()
						if truncated {
							line += "...(truncated)"
						}
						evt := domain.AgentEvent{Type: streamType, Message: line}
						if m, ok := ParseBestEffortMetrics(line); ok {
							mu.Lock()
							metrics.Add(m)
							mu.Unlock()
							evt.InputTokens = m.InputTokens
							evt.OutputTokens = m.OutputTokens
							evt.TotalTokens = m.TotalTokens
							evt.EstimatedCost = m.CostUSD
						}
						if streamType == "stdout" && strings.TrimSpace(line) != "" {
							mu.Lock()
							lastLine = line
							mu.Unlock()
						}
						select {
						case h.events <- evt:
						case <-runCtx.Done():
						}
					}
					if err != nil {
						return
					}
					break
				}
			}
		}
	}

	// Ensure process group is terminated if context expires/cancels.
	stopWatch := make(chan struct{})
	go func() {
		select {
		case <-runCtx.Done():
			h.terminateGroup()
		case <-stopWatch:
		}
	}()

	wg.Add(2)
	go readStream(stdout, "stdout")
	go readStream(stderr, "stderr")
	wg.Wait()

	waitErr := h.cmd.Wait()
	close(stopWatch)

	mu.Lock()
	res := domain.AgentRunResult{
		Summary:       lastLine,
		InputTokens:   metrics.InputTokens,
		OutputTokens:  metrics.OutputTokens,
		TotalTokens:   metrics.TotalTokens,
		EstimatedCost: metrics.CostUSD,
	}
	mu.Unlock()

	if waitErr != nil {
		var exitErr *exec.ExitError
		if errors.As(waitErr, &exitErr) {
			res.ExitCode = exitErr.ExitCode()
		} else {
			res.ExitCode = -1
		}
		if errors.Is(runCtx.Err(), context.DeadlineExceeded) {
			waitErr = fmt.Errorf("agent timed out: %w", context.DeadlineExceeded)
		} else if errors.Is(runCtx.Err(), context.Canceled) {
			waitErr = fmt.Errorf("agent cancelled: %w", context.Canceled)
		}
	}

	h.result = res
	h.waitErr = waitErr
}

func (h *ProcessHandle) terminateGroup() {
	h.stopOnce.Do(func() {
		if h.cmd.Process == nil {
			h.cancel()
			return
		}
		pgid := h.cmd.Process.Pid
		_ = syscall.Kill(-pgid, syscall.SIGTERM)

		go func() {
			timer := time.NewTimer(h.grace)
			defer timer.Stop()
			select {
			case <-h.done:
			case <-timer.C:
				_ = syscall.Kill(-pgid, syscall.SIGKILL)
			}
		}()
		h.cancel()
	})
}
