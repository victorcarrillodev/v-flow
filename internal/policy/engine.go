package policy

import (
	"fmt"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Layer identifies the 5 deterministic precedence layers (1 = highest, never overridden).
type Layer int

const (
	LayerSecurity Layer = 1 // Immutable security denials & quarantine
	LayerProject  Layer = 2 // Mandatory project policy (.vflow/policy.yaml)
	LayerTask     Layer = 3 // Explicit task/session permissions
	LayerAgent    Layer = 4 // Agent compatibility matrix
	LayerGlobal   Layer = 5 // Global defaults (~/.config/vflow/policy.yaml)
)

// Request describes an operation evaluated by the PolicyEngine.
type Request struct {
	Action           string
	TrustStatus      domain.TrustStatus
	SecurityDenied   bool
	ProjectDenied    bool
	AgentUnsupported bool
	RequiresWrite    bool
	RequiresNetwork  bool
	LayerAllows      map[Layer]bool
}

// Decision is the deterministic outcome of a policy evaluation.
type Decision struct {
	Allowed       bool
	NeedsApproval bool
	GateType      domain.ApprovalGateType
	Layer         Layer
	Reason        string
}

// Engine evaluates governance rules across all 5 precedence layers.
type Engine struct {
	mode domain.AutonomyMode
}

// NewEngine creates a PolicyEngine defaulting to AutonomySupervised (P5).
// Unknown modes fail closed to AutonomySupervised so mandatory gates are never skipped.
func NewEngine(mode domain.AutonomyMode) *Engine {
	switch mode {
	case domain.AutonomyManual, domain.AutonomySupervised, domain.AutonomyAutoLimited:
	default:
		mode = domain.AutonomySupervised
	}
	return &Engine{mode: mode}
}

// Mode returns the configured autonomy mode.
func (e *Engine) Mode() domain.AutonomyMode {
	return e.mode
}

// Evaluate applies strict 5-layer precedence where lower layers never override higher denials.
func (e *Engine) Evaluate(req Request) Decision {
	// Layer 1: immutable security denials & quarantine.
	if req.SecurityDenied || req.TrustStatus == domain.TrustBlocked {
		return Decision{Allowed: false, Layer: LayerSecurity, Reason: "blocked by immutable security policy"}
	}
	if req.TrustStatus == domain.TrustQuarantined || (req.TrustStatus != "" && req.TrustStatus != domain.TrustTrusted) || req.Action == "use_quarantined_capability" {
		return Decision{
			Allowed:       false,
			NeedsApproval: true,
			GateType:      domain.GateCapabilityQuarantine,
			Layer:         LayerSecurity,
			Reason:        "capability is quarantined and requires explicit human approval",
		}
	}

	// Layer 2: mandatory project denials.
	if req.ProjectDenied {
		return Decision{Allowed: false, Layer: LayerProject, Reason: "denied by project policy"}
	}

	// Mandatory approval gates in supervised and manual modes.
	if e.mode == domain.AutonomySupervised || e.mode == domain.AutonomyManual {
		if gate, required := mandatoryGate(req); required {
			return Decision{
				Allowed:       false,
				NeedsApproval: true,
				GateType:      gate,
				Layer:         LayerSecurity,
				Reason:        fmt.Sprintf("action %q requires human approval in %s mode", req.Action, e.mode),
			}
		}
	}

	// Layer 4: agent compatibility.
	if req.AgentUnsupported {
		return Decision{Allowed: false, Layer: LayerAgent, Reason: "capability unsupported by target agent"}
	}

	// Layer 3 & 5: explicit allow or default allow for safe trusted actions.
	if req.LayerAllows[LayerTask] {
		return Decision{Allowed: true, Layer: LayerTask, Reason: "allowed by task/session permission"}
	}
	if e.mode == domain.AutonomyManual {
		return Decision{
			Allowed:       false,
			NeedsApproval: true,
			GateType:      domain.GateWorkflowApproval,
			Layer:         LayerGlobal,
			Reason:        "manual mode requires approval for action",
		}
	}
	return Decision{Allowed: true, Layer: LayerGlobal, Reason: "allowed by policy defaults"}
}

// RejectUntrustedPolicyMutation enforces Constitution P5 prompt-injection defense.
func (e *Engine) RejectUntrustedPolicyMutation(isUntrusted bool) error {
	if isUntrusted {
		return fmt.Errorf("%w: untrusted context cannot modify policies or bypass approval gates", domain.ErrUnauthorized)
	}
	return nil
}

func mandatoryGate(req Request) (domain.ApprovalGateType, bool) {
	switch req.Action {
	case "integrate":
		return domain.GateIntegration, true
	case "use_quarantined_capability":
		return domain.GateCapabilityQuarantine, true
	case "mcp_write", "mcp_network", "mcp_sensitive":
		return domain.GateMCPToolAccess, true
	case "fallback_agent":
		return domain.GateFallbackAgentSwitch, true
	case "dirty_tree":
		return domain.GateDirtyWorkingTree, true
	}
	if req.Action == "mcp_invoke" && (req.RequiresWrite || req.RequiresNetwork) {
		return domain.GateMCPToolAccess, true
	}
	return "", false
}
