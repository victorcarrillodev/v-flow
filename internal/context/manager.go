package ctxmgr

import (
	"context"
	"os"
	"path/filepath"
	"strings"
	"unicode/utf8"
)

// Chunk represents a single context fragment with explicit trust labeling (P5).
type Chunk struct {
	Layer      string // "project", "task", "agent", "session", "retrieved"
	Source     string
	Content    string
	TrustLabel string // "trusted_core" or "untrusted_context"
}

// MemoryProvider is the pure port for future persistent memory adapters (e.g. Engram).
type MemoryProvider interface {
	Query(ctx context.Context, query string, limit int) ([]Chunk, error)
}

// CodeIntelligenceProvider is the pure port for future code graph adapters (e.g. CodeGraph).
type CodeIntelligenceProvider interface {
	FindRelated(ctx context.Context, repoPath, symbol string, limit int) ([]Chunk, error)
}

// LocalIndexProvider gathers lightweight local repo context and marks all retrieved
// file/search content strictly as untrusted_context.
type LocalIndexProvider struct{}

// ListFiles returns relative paths in repoPath skipping .git, node_modules, dist, target.
func (LocalIndexProvider) ListFiles(repoPath string, maxFiles int) ([]string, error) {
	if maxFiles <= 0 {
		maxFiles = 200
	}
	cleanRepo := filepath.Clean(repoPath)
	skip := map[string]bool{".git": true, "node_modules": true, "dist": true, "target": true, "bin": true}
	var files []string
	err := filepath.WalkDir(cleanRepo, func(p string, d os.DirEntry, wErr error) error {
		if wErr != nil {
			if p == cleanRepo {
				return wErr
			}
			return nil
		}
		if d.Type()&os.ModeSymlink != 0 {
			return nil
		}
		if d.IsDir() {
			if skip[d.Name()] {
				return filepath.SkipDir
			}
			return nil
		}
		if len(files) >= maxFiles {
			return filepath.SkipAll
		}
		rel, err := filepath.Rel(cleanRepo, p)
		if err == nil {
			files = append(files, filepath.ToSlash(rel))
		}
		return nil
	})
	return files, err
}

// Manager assembles bounded 5-layer context packages for agent tasks.
type Manager struct {
	local    LocalIndexProvider
	memory   MemoryProvider
	codeInt  CodeIntelligenceProvider
	maxBytes int
}

// NewManager creates a ContextManager with optional MemoryProvider / CodeIntelligenceProvider.
func NewManager(mem MemoryProvider, codeInt CodeIntelligenceProvider, maxBytes int) *Manager {
	if maxBytes <= 0 {
		maxBytes = 32 * 1024
	}
	return &Manager{memory: mem, codeInt: codeInt, maxBytes: maxBytes}
}

// Build assembles context chunks across the 5 layers respecting the byte budget.
// All repo/memory/code-intel content is strictly tagged "untrusted_context".
func (m *Manager) Build(ctx context.Context, repoPath, taskPrompt string) []Chunk {
	var chunks []Chunk
	used := 0
	add := func(c Chunk) {
		if used >= m.maxBytes {
			return
		}
		avail := m.maxBytes - used
		if len(c.Content) > avail {
			i := avail
			for i > 0 && !utf8.RuneStart(c.Content[i]) {
				i--
			}
			c.Content = c.Content[:i]
		}
		used += len(c.Content)
		chunks = append(chunks, c)
	}

	if taskPrompt != "" {
		add(Chunk{
			Layer:      "task",
			Source:     "task_prompt",
			Content:    taskPrompt,
			TrustLabel: "trusted_core",
		})
	}

	if repoPath != "" {
		if files, err := m.local.ListFiles(repoPath, 100); err == nil && len(files) > 0 {
			add(Chunk{
				Layer:      "project",
				Source:     "local_index",
				Content:    strings.Join(files, "\n"),
				TrustLabel: "untrusted_context",
			})
		}
	}

	if m.memory != nil && taskPrompt != "" {
		if memChunks, err := m.memory.Query(ctx, taskPrompt, 5); err == nil {
			for _, mc := range memChunks {
				mc.Layer = "retrieved"
				mc.TrustLabel = "untrusted_context"
				add(mc)
			}
		}
	}

	if m.codeInt != nil && repoPath != "" && taskPrompt != "" {
		if ciChunks, err := m.codeInt.FindRelated(ctx, repoPath, taskPrompt, 5); err == nil {
			for _, cc := range ciChunks {
				cc.Layer = "retrieved"
				cc.TrustLabel = "untrusted_context"
				add(cc)
			}
		}
	}

	return chunks
}
