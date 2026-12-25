package policy_test

import (
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

func TestNewEngine_DefaultsToSupervised(t *testing.T) {
	if got := policy.NewEngine("").Mode(); got != domain.AutonomySupervised {
		t.Fatalf("expected default mode %q, got %q", domain.AutonomySupervised, got)
	}
	if got := policy.NewEngine(domain.AutonomyManual).Mode(); got != domain.AutonomyManual {
		t.Fatalf("expected explicit mode to be kept, got %q", got)
	}
}

func TestNewEngine_UnknownModeFailsClosed(t *testing.T) {
	eng := policy.NewEngine(domain.AutonomyMode("yolo"))
	if eng.Mode() != domain.AutonomySupervised {
		t.Fatalf("unknown mode must fall back to supervised, got %q", eng.Mode())
	}
	d := eng.Evaluate(policy.Request{Action: "integrate", TrustStatus: domain.TrustTrusted})
	if d.Allowed || !d.NeedsApproval || d.GateType != domain.GateIntegration {
		t.Fatalf("unknown mode must keep mandatory gates, got %+v", d)
	}
}

func TestEngine_Evaluate(t *testing.T) {
	allowAll := map[policy.Layer]bool{policy.LayerTask: true, policy.LayerGlobal: true, policy.LayerAgent: true}

	cases := []struct {
		name         string
		mode         domain.AutonomyMode
		req          policy.Request
		wantAllowed  bool
		wantApproval bool
		wantGate     domain.ApprovalGateType
		wantLayer    policy.Layer
	}{
		{
			name:      "blocked trust hard-denies at security layer even with allows",
			mode:      domain.AutonomyAutoLimited,
			req:       policy.Request{Action: "run_command", TrustStatus: domain.TrustBlocked, LayerAllows: allowAll},
			wantLayer: policy.LayerSecurity,
		},
		{
			name:      "security denial wins over project and task allows",
			mode:      domain.AutonomyAutoLimited,
			req:       policy.Request{Action: "run_command", SecurityDenied: true, TrustStatus: domain.TrustTrusted, LayerAllows: allowAll},
			wantLayer: policy.LayerSecurity,
		},
		{
			name:         "quarantine requires approval even in auto_limited",
			mode:         domain.AutonomyAutoLimited,
			req:          policy.Request{Action: "use_capability", TrustStatus: domain.TrustQuarantined, LayerAllows: allowAll},
			wantApproval: true,
			wantGate:     domain.GateCapabilityQuarantine,
			wantLayer:    policy.LayerSecurity,
		},
		{
			name:      "project denial beats mandatory gate evaluation",
			mode:      domain.AutonomySupervised,
			req:       policy.Request{Action: "integrate", ProjectDenied: true, TrustStatus: domain.TrustTrusted},
			wantLayer: policy.LayerProject,
		},
		{
			name:         "mcp_invoke with network requires MCP gate in supervised",
			mode:         domain.AutonomySupervised,
			req:          policy.Request{Action: "mcp_invoke", RequiresNetwork: true, TrustStatus: domain.TrustTrusted},
			wantApproval: true,
			wantGate:     domain.GateMCPToolAccess,
			wantLayer:    policy.LayerSecurity,
		},
		{
			name:         "mcp_invoke with write requires MCP gate in manual",
			mode:         domain.AutonomyManual,
			req:          policy.Request{Action: "mcp_invoke", RequiresWrite: true, TrustStatus: domain.TrustTrusted},
			wantApproval: true,
			wantGate:     domain.GateMCPToolAccess,
			wantLayer:    policy.LayerSecurity,
		},
		{
			name:        "read-only mcp_invoke is allowed by defaults in supervised",
			mode:        domain.AutonomySupervised,
			req:         policy.Request{Action: "mcp_invoke", TrustStatus: domain.TrustTrusted},
			wantAllowed: true,
			wantLayer:   policy.LayerGlobal,
		},
		{
			name:         "use_quarantined_capability action is always gated in supervised",
			mode:         domain.AutonomySupervised,
			req:          policy.Request{Action: "use_quarantined_capability", TrustStatus: domain.TrustTrusted},
			wantApproval: true,
			wantGate:     domain.GateCapabilityQuarantine,
			wantLayer:    policy.LayerSecurity,
		},
		{
			name:      "agent unsupported denies even with task allow",
			mode:      domain.AutonomySupervised,
			req:       policy.Request{Action: "run_command", AgentUnsupported: true, TrustStatus: domain.TrustTrusted, LayerAllows: allowAll},
			wantLayer: policy.LayerAgent,
		},
		{
			name:        "task permission allows in manual mode",
			mode:        domain.AutonomyManual,
			req:         policy.Request{Action: "run_command", TrustStatus: domain.TrustTrusted, LayerAllows: map[policy.Layer]bool{policy.LayerTask: true}},
			wantAllowed: true,
			wantLayer:   policy.LayerTask,
		},
		{
			name:         "manual mode without task permission requires workflow approval",
			mode:         domain.AutonomyManual,
			req:          policy.Request{Action: "run_command", TrustStatus: domain.TrustTrusted},
			wantApproval: true,
			wantGate:     domain.GateWorkflowApproval,
			wantLayer:    policy.LayerGlobal,
		},
		{
			name:        "auto_limited skips mandatory gates for trusted actions",
			mode:        domain.AutonomyAutoLimited,
			req:         policy.Request{Action: "integrate", TrustStatus: domain.TrustTrusted},
			wantAllowed: true,
			wantLayer:   policy.LayerGlobal,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			d := policy.NewEngine(tc.mode).Evaluate(tc.req)
			if d.Allowed != tc.wantAllowed || d.NeedsApproval != tc.wantApproval || d.GateType != tc.wantGate || d.Layer != tc.wantLayer {
				t.Fatalf("got %+v; want allowed=%v approval=%v gate=%q layer=%d",
					d, tc.wantAllowed, tc.wantApproval, tc.wantGate, tc.wantLayer)
			}
			if d.Reason == "" {
				t.Fatalf("decision must always carry a reason for auditability")
			}
		})
	}
}

func TestEngine_RejectUntrustedPolicyMutation_AllowsTrusted(t *testing.T) {
	if err := policy.NewEngine("").RejectUntrustedPolicyMutation(false); err != nil {
		t.Fatalf("trusted mutation must not be rejected: %v", err)
	}
}
