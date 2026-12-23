package capability

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// The 7 canonical capability categories.
const (
	CategorySkill        = "skill"
	CategoryProjectSkill = "project_skill"
	CategoryHook         = "hook"
	CategoryMCP          = "mcp"
	CategoryRule         = "rule"
	CategoryTool         = "tool"
	CategoryExtension    = "extension"
)

// The 5 scanned ecosystems.
const (
	EcosystemVFlow    = "vflow"
	EcosystemClaude   = "claude"
	EcosystemOpenCode = "opencode"
	EcosystemCodex    = "codex"
	EcosystemGemini   = "gemini"
)

type scanRule struct {
	relPath   string
	category  string
	ecosystem string
	scope     string
	globSkill bool
}

var defaultScanRules = []scanRule{
	// Open standards & V-Flow
	{relPath: "AGENTS.md", category: CategoryRule, ecosystem: EcosystemVFlow, scope: "project"},
	{relPath: ".mcp.json", category: CategoryMCP, ecosystem: EcosystemVFlow, scope: "project"},
	{relPath: ".agents/skills", category: CategorySkill, ecosystem: EcosystemVFlow, scope: "project", globSkill: true},
	{relPath: ".vflow/skills", category: CategoryProjectSkill, ecosystem: EcosystemVFlow, scope: "project", globSkill: true},
	{relPath: ".vflow/hooks.json", category: CategoryHook, ecosystem: EcosystemVFlow, scope: "project"},
	{relPath: ".vflow/tools.json", category: CategoryTool, ecosystem: EcosystemVFlow, scope: "project"},
	{relPath: ".vflow/extensions.json", category: CategoryExtension, ecosystem: EcosystemVFlow, scope: "project"},
	// Claude Code
	{relPath: "CLAUDE.md", category: CategoryRule, ecosystem: EcosystemClaude, scope: "project"},
	{relPath: ".claude/settings.json", category: CategoryHook, ecosystem: EcosystemClaude, scope: "project"},
	{relPath: ".claude/skills", category: CategorySkill, ecosystem: EcosystemClaude, scope: "project", globSkill: true},
	// OpenCode
	{relPath: "opencode.json", category: CategoryMCP, ecosystem: EcosystemOpenCode, scope: "project"},
	{relPath: ".opencode/plugins", category: CategoryExtension, ecosystem: EcosystemOpenCode, scope: "project"},
	// Codex CLI
	{relPath: ".codex/config.toml", category: CategoryMCP, ecosystem: EcosystemCodex, scope: "project"},
	// Gemini / Antigravity
	{relPath: "GEMINI.md", category: CategoryRule, ecosystem: EcosystemGemini, scope: "project"},
	{relPath: ".gemini/settings.json", category: CategoryHook, ecosystem: EcosystemGemini, scope: "project"},
}

// Discover scans a project repository across all 5 ecosystems and 7 categories.
// Every discovered resource receives a deterministic ID and SHA-256 content digest.
func Discover(projectID, repoPath string) ([]domain.Capability, error) {
	cleanRepo := filepath.Clean(repoPath)
	var discovered []domain.Capability

	for _, rule := range defaultScanRules {
		full := filepath.Join(cleanRepo, filepath.FromSlash(rule.relPath))
		info, err := os.Stat(full)
		if err != nil {
			continue
		}
		if rule.globSkill && info.IsDir() {
			entries, readErr := os.ReadDir(full)
			if readErr != nil {
				continue
			}
			for _, entry := range entries {
				if !entry.IsDir() {
					continue
				}
				skillPath := filepath.Join(full, entry.Name(), "SKILL.md")
				if _, sErr := os.Stat(skillPath); sErr != nil {
					continue
				}
				capItem, buildErr := buildCapability(projectID, cleanRepo, skillPath, entry.Name(), rule)
				if buildErr == nil {
					discovered = append(discovered, capItem)
				}
			}
			continue
		}
		if info.IsDir() {
			entries, readErr := os.ReadDir(full)
			if readErr != nil {
				continue
			}
			for _, entry := range entries {
				if entry.IsDir() {
					continue
				}
				itemPath := filepath.Join(full, entry.Name())
				capItem, buildErr := buildCapability(projectID, cleanRepo, itemPath, entry.Name(), rule)
				if buildErr == nil {
					discovered = append(discovered, capItem)
				}
			}
			continue
		}
		capItem, buildErr := buildCapability(projectID, cleanRepo, full, filepath.Base(rule.relPath), rule)
		if buildErr == nil {
			discovered = append(discovered, capItem)
		}
	}

	return discovered, nil
}

func buildCapability(projectID, repoRoot, fullPath, name string, rule scanRule) (domain.Capability, error) {
	data, err := os.ReadFile(fullPath) //nolint:gosec // Discovery reads project files explicitly being scanned.
	if err != nil {
		return domain.Capability{}, err
	}
	rel, err := filepath.Rel(repoRoot, fullPath)
	if err != nil {
		rel = fullPath
	}
	relSlash := filepath.ToSlash(rel)

	contentHash := sha256.Sum256(data)
	idSeed := fmt.Sprintf("%s:%s:%s:%s", projectID, rule.ecosystem, rule.category, relSlash)
	idHash := sha256.Sum256([]byte(idSeed))
	id := "cap-" + hex.EncodeToString(idHash[:8])

	meta := map[string]string{
		"size_bytes": fmt.Sprintf("%d", len(data)),
	}
	if strings.HasSuffix(name, "SKILL.md") {
		meta["format"] = "agent-skill-md"
	}

	return domain.Capability{
		ID:            id,
		ProjectID:     projectID,
		Name:          name,
		Category:      rule.category,
		Scope:         rule.scope,
		Ecosystem:     rule.ecosystem,
		SourcePath:    relSlash,
		ContentSHA256: hex.EncodeToString(contentHash[:]),
		TrustStatus:   domain.TrustQuarantined,
		Metadata:      meta,
	}, nil
}
