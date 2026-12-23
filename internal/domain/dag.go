package domain

import (
	"fmt"
	"sort"
)

// ValidateTaskDAG checks reference integrity and acyclicity, returning a
// deterministic topological ordering of task IDs.
func ValidateTaskDAG(tasks []Task, deps []TaskDependency) ([]string, error) {
	nodes := make(map[string]bool, len(tasks))
	for _, t := range tasks {
		if t.ID == "" {
			return nil, fmt.Errorf("%w: task ID cannot be empty", ErrValidation)
		}
		if nodes[t.ID] {
			return nil, fmt.Errorf("%w: duplicate task ID %q", ErrValidation, t.ID)
		}
		nodes[t.ID] = true
	}

	adj := make(map[string][]string, len(tasks))
	inDegree := make(map[string]int, len(tasks))
	for id := range nodes {
		inDegree[id] = 0
	}

	for _, d := range deps {
		if !nodes[d.TaskID] {
			return nil, fmt.Errorf("%w: dependency references unknown task %q", ErrValidation, d.TaskID)
		}
		if !nodes[d.DependsOnID] {
			return nil, fmt.Errorf("%w: task %q depends on unknown task %q", ErrValidation, d.TaskID, d.DependsOnID)
		}
		if d.TaskID == d.DependsOnID {
			return nil, fmt.Errorf("%w: task %q depends on itself", ErrCycleDetected, d.TaskID)
		}
		adj[d.DependsOnID] = append(adj[d.DependsOnID], d.TaskID)
		inDegree[d.TaskID]++
	}

	return topoSortKahn(nodes, adj, inDegree)
}

// ValidateWorkflow validates schema version, node types, required trigger/end nodes,
// edge references, acyclicity, and basic per-node configuration rules.
func ValidateWorkflow(wf WorkflowDefinition) ([]string, error) {
	if wf.SchemaVersion == "" {
		return nil, fmt.Errorf("%w: schema_version is required", ErrInvalidWorkflow)
	}
	if wf.Name == "" {
		return nil, fmt.Errorf("%w: name is required", ErrInvalidWorkflow)
	}
	if len(wf.Nodes) == 0 {
		return nil, fmt.Errorf("%w: workflow must contain at least one node", ErrInvalidWorkflow)
	}

	nodes := make(map[string]bool, len(wf.Nodes))
	hasTrigger := false
	hasEnd := false

	for _, n := range wf.Nodes {
		if n.ID == "" {
			return nil, fmt.Errorf("%w: node id cannot be empty", ErrInvalidWorkflow)
		}
		if nodes[n.ID] {
			return nil, fmt.Errorf("%w: duplicate node id %q", ErrInvalidWorkflow, n.ID)
		}
		if !IsValidNodeType(n.Type) {
			return nil, fmt.Errorf("%w: node %q has invalid type %q", ErrInvalidWorkflow, n.ID, n.Type)
		}
		if n.Type == NodeTrigger {
			hasTrigger = true
		}
		if n.Type == NodeEnd {
			hasEnd = true
		}
		if err := validateNodeConfig(n); err != nil {
			return nil, err
		}
		nodes[n.ID] = true
	}

	if !hasTrigger {
		return nil, fmt.Errorf("%w: workflow requires at least one trigger node", ErrInvalidWorkflow)
	}
	if !hasEnd {
		return nil, fmt.Errorf("%w: workflow requires at least one end node", ErrInvalidWorkflow)
	}

	adj := make(map[string][]string, len(wf.Nodes))
	inDegree := make(map[string]int, len(wf.Nodes))
	for id := range nodes {
		inDegree[id] = 0
	}

	for _, e := range wf.Edges {
		if !nodes[e.Source] {
			return nil, fmt.Errorf("%w: edge references unknown source node %q", ErrInvalidWorkflow, e.Source)
		}
		if !nodes[e.Target] {
			return nil, fmt.Errorf("%w: edge references unknown target node %q", ErrInvalidWorkflow, e.Target)
		}
		if e.Source == e.Target {
			return nil, fmt.Errorf("%w: self-edge on node %q", ErrCycleDetected, e.Source)
		}
		adj[e.Source] = append(adj[e.Source], e.Target)
		inDegree[e.Target]++
	}

	return topoSortKahn(nodes, adj, inDegree)
}

func validateNodeConfig(n WorkflowNode) error {
	switch n.Type {
	case NodeCondition:
		if n.Config["expr"] == "" {
			return fmt.Errorf("%w: condition node %q requires config.expr", ErrInvalidWorkflow, n.ID)
		}
	case NodeGitOperation:
		op := n.Config["operation"]
		if op == "" {
			return fmt.Errorf("%w: git_operation node %q requires config.operation", ErrInvalidWorkflow, n.ID)
		}
		switch op {
		case "create_worktree", "capture_diff", "integrate":
		default:
			return fmt.Errorf("%w: git_operation node %q has unsupported operation %q", ErrInvalidWorkflow, n.ID, op)
		}
	}
	return nil
}

func topoSortKahn(nodes map[string]bool, adj map[string][]string, inDegree map[string]int) ([]string, error) {
	queue := make([]string, 0, len(nodes))
	for id := range nodes {
		if inDegree[id] == 0 {
			queue = append(queue, id)
		}
	}
	sort.Strings(queue)

	order := make([]string, 0, len(nodes))
	for len(queue) > 0 {
		curr := queue[0]
		queue = queue[1:]
		order = append(order, curr)

		nexts := adj[curr]
		sort.Strings(nexts)
		for _, nxt := range nexts {
			inDegree[nxt]--
			if inDegree[nxt] == 0 {
				queue = append(queue, nxt)
				sort.Strings(queue)
			}
		}
	}

	if len(order) != len(nodes) {
		return nil, fmt.Errorf("%w: graph contains a cycle", ErrCycleDetected)
	}
	return order, nil
}
