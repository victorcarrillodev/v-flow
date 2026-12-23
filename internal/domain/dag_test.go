package domain_test

import (
	"errors"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestValidateTaskDAG_DiamondAndCycles(t *testing.T) {
	tasks := []domain.Task{
		{ID: "a"}, {ID: "b"}, {ID: "c"}, {ID: "d"},
	}
	diamond := []domain.TaskDependency{
		{TaskID: "b", DependsOnID: "a"},
		{TaskID: "c", DependsOnID: "a"},
		{TaskID: "d", DependsOnID: "b"},
		{TaskID: "d", DependsOnID: "c"},
	}

	order, err := domain.ValidateTaskDAG(tasks, diamond)
	if err != nil {
		t.Fatalf("diamond DAG should be valid, got %v", err)
	}
	if len(order) != 4 || order[0] != "a" || order[3] != "d" {
		t.Fatalf("unexpected topological order: %v", order)
	}

	// Self-loop
	_, err = domain.ValidateTaskDAG([]domain.Task{{ID: "x"}}, []domain.TaskDependency{{TaskID: "x", DependsOnID: "x"}})
	if !errors.Is(err, domain.ErrCycleDetected) {
		t.Fatalf("expected ErrCycleDetected for self-loop, got %v", err)
	}

	// 3-node cycle
	cycle := []domain.TaskDependency{
		{TaskID: "b", DependsOnID: "a"},
		{TaskID: "c", DependsOnID: "b"},
		{TaskID: "a", DependsOnID: "c"},
	}
	_, err = domain.ValidateTaskDAG(tasks[:3], cycle)
	if !errors.Is(err, domain.ErrCycleDetected) {
		t.Fatalf("expected ErrCycleDetected for 3-node cycle, got %v", err)
	}

	// Missing reference
	_, err = domain.ValidateTaskDAG(tasks[:1], []domain.TaskDependency{{TaskID: "a", DependsOnID: "missing"}})
	if !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for missing dep, got %v", err)
	}
}

func TestValidateWorkflow_AllTenNodes(t *testing.T) {
	wf := domain.WorkflowDefinition{
		SchemaVersion: "1.0",
		Name:          "Full 10-node workflow",
		Nodes: []domain.WorkflowNode{
			{ID: "n1", Type: domain.NodeTrigger},
			{ID: "n2", Type: domain.NodeCapabilityResolver},
			{ID: "n3", Type: domain.NodeTask, Config: map[string]string{"title": "Prepare"}},
			{ID: "n4", Type: domain.NodeParallelMerge},
			{ID: "n5", Type: domain.NodeAgent, Config: map[string]string{"prompt": "Edit code"}},
			{ID: "n6", Type: domain.NodeCondition, Config: map[string]string{"expr": "exists:status"}},
			{ID: "n7", Type: domain.NodeVerification},
			{ID: "n8", Type: domain.NodeApproval, Config: map[string]string{"reason": "Review changes"}},
			{ID: "n9", Type: domain.NodeGitOperation, Config: map[string]string{"operation": "capture_diff"}},
			{ID: "n10", Type: domain.NodeEnd},
		},
		Edges: []domain.WorkflowEdge{
			{Source: "n1", Target: "n2"},
			{Source: "n2", Target: "n3"},
			{Source: "n3", Target: "n4"},
			{Source: "n4", Target: "n5"},
			{Source: "n5", Target: "n6"},
			{Source: "n6", Target: "n7"},
			{Source: "n7", Target: "n8"},
			{Source: "n8", Target: "n9"},
			{Source: "n9", Target: "n10"},
		},
	}

	order, err := domain.ValidateWorkflow(wf)
	if err != nil {
		t.Fatalf("valid 10-node workflow rejected: %v", err)
	}
	if len(order) != 10 || order[0] != "n1" || order[9] != "n10" {
		t.Fatalf("unexpected workflow order: %v", order)
	}
}

func TestValidateWorkflow_RejectsInvalidDefs(t *testing.T) {
	cases := []struct {
		name    string
		wf      domain.WorkflowDefinition
		wantErr error
	}{
		{
			name: "unknown node type",
			wf: domain.WorkflowDefinition{
				SchemaVersion: "1.0",
				Name:          "bad",
				Nodes: []domain.WorkflowNode{
					{ID: "n1", Type: domain.NodeTrigger},
					{ID: "n2", Type: "magic_llm"},
					{ID: "n3", Type: domain.NodeEnd},
				},
			},
			wantErr: domain.ErrInvalidWorkflow,
		},
		{
			name: "missing trigger",
			wf: domain.WorkflowDefinition{
				SchemaVersion: "1.0",
				Name:          "no-trigger",
				Nodes:         []domain.WorkflowNode{{ID: "n1", Type: domain.NodeEnd}},
			},
			wantErr: domain.ErrInvalidWorkflow,
		},
		{
			name: "missing end",
			wf: domain.WorkflowDefinition{
				SchemaVersion: "1.0",
				Name:          "no-end",
				Nodes:         []domain.WorkflowNode{{ID: "n1", Type: domain.NodeTrigger}},
			},
			wantErr: domain.ErrInvalidWorkflow,
		},
		{
			name: "cycle in workflow",
			wf: domain.WorkflowDefinition{
				SchemaVersion: "1.0",
				Name:          "cycle",
				Nodes: []domain.WorkflowNode{
					{ID: "n1", Type: domain.NodeTrigger},
					{ID: "n2", Type: domain.NodeTask},
					{ID: "n3", Type: domain.NodeTask},
					{ID: "n4", Type: domain.NodeEnd},
				},
				Edges: []domain.WorkflowEdge{
					{Source: "n1", Target: "n2"},
					{Source: "n2", Target: "n3"},
					{Source: "n3", Target: "n2"},
					{Source: "n3", Target: "n4"},
				},
			},
			wantErr: domain.ErrCycleDetected,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := domain.ValidateWorkflow(tc.wf)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("got error %v, want %v", err, tc.wantErr)
			}
		})
	}
}
