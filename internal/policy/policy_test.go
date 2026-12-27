package policy_test

import (
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

func TestPolicyEngine_FiveLayerPrecedenceAndSupervisedGates(t *testing.T) {
	eng := policy.NewEngine(domain.AutonomySupervised)

	// Layer 1 (quarantine) cannot be overridden by global/task allow.
	dec := eng.Evaluate(policy.Request{
		Action:      "use_capability",
		TrustStatus: domain.TrustQuarantined,
		LayerAllows: map[policy.Layer]bool{
			policy.LayerGlobal: true,
			policy.LayerTask:   true,
			policy.LayerAgent:  true,
		},
	})
	if dec.Allowed || !dec.NeedsApproval || dec.GateType != domain.GateCapabilityQuarantine {
		t.Fatalf("expected quarantined capability to require approval, got %+v", dec)
	}

	// Layer 2 (project mandatory denial) overrides Layer 3/4/5 allows.
	dec = eng.Evaluate(policy.Request{
		Action:        "run_command",
		ProjectDenied: true,
		TrustStatus:   domain.TrustTrusted,
		LayerAllows:   map[policy.Layer]bool{policy.LayerTask: true, policy.LayerGlobal: true},
	})
	if dec.Allowed || dec.NeedsApproval {
		t.Fatalf("expected project mandatory denial to hard-deny, got %+v", dec)
	}

	// Supervised mode enforces all 5 mandatory gates.
	gates := []struct {
		action string
		want   domain.ApprovalGateType
	}{
		{"integrate", domain.GateIntegration},
		{"mcp_write", domain.GateMCPToolAccess},
		{"fallback_agent", domain.GateFallbackAgentSwitch},
		{"dirty_tree", domain.GateDirtyWorkingTree},
	}
	for _, tc := range gates {
		d := eng.Evaluate(policy.Request{Action: tc.action, TrustStatus: domain.TrustTrusted})
		if !d.NeedsApproval || d.GateType != tc.want {
			t.Fatalf("action %s: expected gate %s, got %+v", tc.action, tc.want, d)
		}
	}

	// Untrusted context (prompt injection) can NEVER alter policy.
	if err := eng.RejectUntrustedPolicyMutation(true); err == nil {
		t.Fatalf("expected untrusted policy mutation to be rejected")
	}
}

func TestPolicyEngine_FailClosedUnknownTrustAndAutoLimitedQuarantine(t *testing.T) {
	eng := policy.NewEngine(domain.AutonomyAutoLimited)

	dec := eng.Evaluate(policy.Request{
		Action:      "use_capability",
		TrustStatus: domain.TrustStatus("corrupt_status"),
	})
	if dec.Allowed || !dec.NeedsApproval || dec.GateType != domain.GateCapabilityQuarantine {
		t.Fatalf("expected unknown TrustStatus to fail closed, got %+v", dec)
	}

	qDec := eng.Evaluate(policy.Request{
		Action: "use_quarantined_capability",
	})
	if qDec.Allowed || !qDec.NeedsApproval || qDec.GateType != domain.GateCapabilityQuarantine {
		t.Fatalf("expected use_quarantined_capability to require approval in auto_limited, got %+v", qDec)
	}
}
