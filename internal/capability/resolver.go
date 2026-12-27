package capability

import (
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

// CompatibilityStatus describes how a capability maps to a target agent adapter.
type CompatibilityStatus string

const (
	CompatNative      CompatibilityStatus = "native"
	CompatAdapted     CompatibilityStatus = "adapted"
	CompatUnsupported CompatibilityStatus = "unsupported"
)

// CompatibilityEngine computes agent compatibility for each capability.
type CompatibilityEngine struct{}

// Check returns the compatibility level between a capability and an agent adapter type.
func (CompatibilityEngine) Check(capItem domain.Capability, adapterType string) (CompatibilityStatus, string) {
	if adapterType == "mock" {
		return CompatNative, "mock adapter accepts all trusted capabilities"
	}
	if capItem.Ecosystem == EcosystemVFlow {
		return CompatNative, "open-standard vflow capability"
	}
	if capItem.Ecosystem == adapterType {
		return CompatNative, "native ecosystem match"
	}
	switch capItem.Category {
	case CategorySkill, CategoryProjectSkill, CategoryRule:
		return CompatAdapted, "portable markdown instruction/skill adapted via prompt context"
	case CategoryMCP, CategoryTool:
		return CompatAdapted, "bridged via Core MCP/tool runner"
	default:
		return CompatUnsupported, "ecosystem-specific hook/extension not natively portable"
	}
}

// ResolvedCapability captures an authorized capability selected for a task.
type ResolvedCapability struct {
	Capability    domain.Capability
	Compatibility CompatibilityStatus
}

// ExcludedCapability explains why a candidate capability was withheld.
type ExcludedCapability struct {
	Capability domain.Capability
	Reason     string
}

// ResolutionResult is the deterministic output of TaskCapabilityResolver.
type ResolutionResult struct {
	Authorized []ResolvedCapability
	Excluded   []ExcludedCapability
}

// TaskCapabilityResolver determines the minimal authorized capability set for a task
// using the 5-layer PolicyEngine and CompatibilityEngine.
type TaskCapabilityResolver struct {
	policy *policy.Engine
	compat CompatibilityEngine
}

// NewResolver constructs a TaskCapabilityResolver.
func NewResolver(pol *policy.Engine) *TaskCapabilityResolver {
	return &TaskCapabilityResolver{policy: pol}
}

// Resolve filters candidates deterministically, excluding quarantined, blocked,
// denied, or incompatible capabilities.
func (r *TaskCapabilityResolver) Resolve(candidates []domain.Capability, adapterType string) ResolutionResult {
	var res ResolutionResult
	for _, c := range candidates {
		compat, compatReason := r.compat.Check(c, adapterType)
		dec := r.policy.Evaluate(policy.Request{
			Action:           "use_capability",
			TrustStatus:      c.TrustStatus,
			AgentUnsupported: compat == CompatUnsupported,
		})
		if !dec.Allowed {
			reason := dec.Reason
			if dec.Layer == policy.LayerAgent && compat == CompatUnsupported {
				reason = compatReason
			}
			res.Excluded = append(res.Excluded, ExcludedCapability{Capability: c, Reason: reason})
			continue
		}
		res.Authorized = append(res.Authorized, ResolvedCapability{
			Capability:    c,
			Compatibility: compat,
		})
	}
	return res
}
