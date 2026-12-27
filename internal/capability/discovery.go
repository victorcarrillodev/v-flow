package capability

import (
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"io"
	"io/fs"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

const maxCapabilityFileBytes = 10 << 20 // 10 MiB cap per scanned file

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
// Symlinks resolving outside repoPath are strictly rejected (Constitution P5).
func Discover(projectID, repoPath string) ([]domain.Capability, error) {
	cleanRepo := filepath.Clean(repoPath)
	repoInfo, statErr := os.Stat(cleanRepo)
	if statErr != nil {
		return nil, fmt.Errorf("stat repository %s: %w", cleanRepo, statErr)
	}
	if !repoInfo.IsDir() {
		return nil, fmt.Errorf("%w: repository path %s is not a directory", domain.ErrValidation, cleanRepo)
	}
	resolvedRoot, err := filepath.EvalSymlinks(cleanRepo)
	if err != nil {
		resolvedRoot = cleanRepo
	}
	var discovered []domain.Capability

	for _, rule := range defaultScanRules {
		full := filepath.Join(cleanRepo, filepath.FromSlash(rule.relPath))
		if !isWithinRoot(resolvedRoot, full) {
			continue
		}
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
				skillDir := filepath.Join(full, entry.Name())
				if !isWithinRoot(resolvedRoot, skillDir) {
					continue
				}
				subInfo, subErr := os.Stat(skillDir)
				if subErr != nil || !subInfo.IsDir() {
					continue
				}
				skillPath := filepath.Join(skillDir, "SKILL.md")
				if !isWithinRoot(resolvedRoot, skillPath) {
					continue
				}
				if sInfo, sErr := os.Stat(skillPath); sErr != nil || !sInfo.Mode().IsRegular() {
					continue
				}
				capItem, buildErr := buildSkillCapability(projectID, cleanRepo, resolvedRoot, skillDir, skillPath, entry.Name(), rule)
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
				itemPath := filepath.Join(full, entry.Name())
				if !isWithinRoot(resolvedRoot, itemPath) {
					continue
				}
				itemInfo, itemErr := os.Stat(itemPath)
				if itemErr != nil || itemInfo.IsDir() || !itemInfo.Mode().IsRegular() {
					continue
				}
				capItem, buildErr := buildCapability(projectID, cleanRepo, resolvedRoot, itemPath, entry.Name(), rule)
				if buildErr == nil {
					discovered = append(discovered, capItem)
				}
			}
			continue
		}
		if !info.Mode().IsRegular() {
			continue
		}
		capItem, buildErr := buildCapability(projectID, cleanRepo, resolvedRoot, full, filepath.Base(rule.relPath), rule)
		if buildErr == nil {
			discovered = append(discovered, capItem)
		}
	}

	return discovered, nil
}

func isWithinRoot(resolvedRoot, target string) bool {
	resolved, err := filepath.EvalSymlinks(target)
	if err != nil {
		return false
	}
	root := filepath.Clean(resolvedRoot)
	return resolved == root || strings.HasPrefix(resolved, root+string(os.PathSeparator))
}

func buildSkillCapability(projectID, repoRoot, resolvedRoot, skillDir, skillMD, name string, rule scanRule) (domain.Capability, error) {
	resolvedSkillDir, err := filepath.EvalSymlinks(skillDir)
	if err != nil {
		return domain.Capability{}, err
	}
	var relFiles []string
	visitedDirs := make(map[string]bool)
	var collectDir func(dir string) error
	collectDir = func(dir string) error {
		resolvedDir, rErr := filepath.EvalSymlinks(dir)
		if rErr != nil {
			return rErr
		}
		if visitedDirs[resolvedDir] {
			return nil
		}
		visitedDirs[resolvedDir] = true
		return filepath.WalkDir(resolvedDir, func(path string, d fs.DirEntry, walkErr error) error {
			if walkErr != nil {
				return walkErr
			}
			if !isWithinRoot(resolvedRoot, path) {
				return fmt.Errorf("symlink escapes repository root: %s", path)
			}
			if d.IsDir() {
				return nil
			}
			if d.Type()&fs.ModeSymlink != 0 {
				info, sErr := os.Stat(path)
				if sErr != nil {
					return sErr
				}
				if info.IsDir() {
					return collectDir(path)
				}
				if !info.Mode().IsRegular() {
					return nil
				}
			} else if !d.Type().IsRegular() {
				return nil
			}
			relToSkill, rErr := filepath.Rel(resolvedSkillDir, path)
			if rErr != nil {
				relToSkill = filepath.Base(path)
			}
			relFiles = append(relFiles, relToSkill)
			return nil
		})
	}
	if err := collectDir(resolvedSkillDir); err != nil {
		return domain.Capability{}, err
	}
	sort.Strings(relFiles)

	hasher := sha256.New()
	var totalBytes int64
	for _, relToSkill := range relFiles {
		fullPath := filepath.Join(resolvedSkillDir, relToSkill)
		f, openErr := os.Open(fullPath) //nolint:gosec // Strictly bounded inside resolvedRoot above.
		if openErr != nil {
			return domain.Capability{}, openErr
		}
		hasher.Write([]byte(filepath.ToSlash(relToSkill)))
		hasher.Write([]byte{0})
		n, copyErr := io.Copy(hasher, io.LimitReader(f, maxCapabilityFileBytes))
		_ = f.Close()
		if copyErr != nil {
			return domain.Capability{}, copyErr
		}
		totalBytes += n
		hasher.Write([]byte{0})
	}

	rel, err := filepath.Rel(repoRoot, skillMD)
	if err != nil {
		rel = skillMD
	}
	relSlash := filepath.ToSlash(rel)
	idSeed := fmt.Sprintf("%s:%s:%s:%s", projectID, rule.ecosystem, rule.category, relSlash)
	idHash := sha256.Sum256([]byte(idSeed))
	return domain.Capability{
		ID:            "cap-" + hex.EncodeToString(idHash[:8]),
		ProjectID:     projectID,
		Name:          name,
		Category:      rule.category,
		Scope:         rule.scope,
		Ecosystem:     rule.ecosystem,
		SourcePath:    relSlash,
		ContentSHA256: hex.EncodeToString(hasher.Sum(nil)),
		TrustStatus:   domain.TrustQuarantined,
		Metadata: map[string]string{
			"size_bytes": fmt.Sprintf("%d", totalBytes),
			"file_count": fmt.Sprintf("%d", len(relFiles)),
			"format":     "agent-skill-md",
		},
	}, nil
}

func buildCapability(projectID, repoRoot, resolvedRoot, fullPath, name string, rule scanRule) (domain.Capability, error) {
	if !isWithinRoot(resolvedRoot, fullPath) {
		return domain.Capability{}, fmt.Errorf("path escapes repository root: %s", fullPath)
	}
	f, err := os.Open(fullPath) //nolint:gosec // Strictly bounded inside resolvedRoot above.
	if err != nil {
		return domain.Capability{}, err
	}
	defer func() { _ = f.Close() }()
	hasher := sha256.New()
	n, err := io.Copy(hasher, io.LimitReader(f, maxCapabilityFileBytes))
	if err != nil {
		return domain.Capability{}, err
	}
	rel, err := filepath.Rel(repoRoot, fullPath)
	if err != nil {
		rel = fullPath
	}
	relSlash := filepath.ToSlash(rel)

	idSeed := fmt.Sprintf("%s:%s:%s:%s", projectID, rule.ecosystem, rule.category, relSlash)
	idHash := sha256.Sum256([]byte(idSeed))
	id := "cap-" + hex.EncodeToString(idHash[:8])

	return domain.Capability{
		ID:            id,
		ProjectID:     projectID,
		Name:          name,
		Category:      rule.category,
		Scope:         rule.scope,
		Ecosystem:     rule.ecosystem,
		SourcePath:    relSlash,
		ContentSHA256: hex.EncodeToString(hasher.Sum(nil)),
		TrustStatus:   domain.TrustQuarantined,
		Metadata: map[string]string{
			"size_bytes": fmt.Sprintf("%d", n),
		},
	}, nil
}
