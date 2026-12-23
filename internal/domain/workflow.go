package domain

// NodeType enumerates the 10 standard workflow node types supported by the V-Flow Core.
type NodeType string

const (
	NodeTrigger            NodeType = "trigger"
	NodeAgent              NodeType = "agent"
	NodeTask               NodeType = "task"
	NodeCondition          NodeType = "condition"
	NodeParallelMerge      NodeType = "parallel_merge"
	NodeCapabilityResolver NodeType = "capability_resolver"
	NodeApproval           NodeType = "approval"
	NodeVerification       NodeType = "verification"
	NodeGitOperation       NodeType = "git_operation"
	NodeEnd                NodeType = "end"
)

// AllNodeTypes returns the canonical set of 10 valid workflow node types.
func AllNodeTypes() []NodeType {
	return []NodeType{
		NodeTrigger,
		NodeAgent,
		NodeTask,
		NodeCondition,
		NodeParallelMerge,
		NodeCapabilityResolver,
		NodeApproval,
		NodeVerification,
		NodeGitOperation,
		NodeEnd,
	}
}

// IsValidNodeType reports whether nt is one of the 10 standard workflow node types.
func IsValidNodeType(nt NodeType) bool {
	switch nt {
	case NodeTrigger,
		NodeAgent,
		NodeTask,
		NodeCondition,
		NodeParallelMerge,
		NodeCapabilityResolver,
		NodeApproval,
		NodeVerification,
		NodeGitOperation,
		NodeEnd:
		return true
	default:
		return false
	}
}

// WorkflowDefinition is the UI-agnostic declarative DAG schema (independent of React Flow).
type WorkflowDefinition struct {
	SchemaVersion string                `json:"schema_version" yaml:"schema_version"`
	Name          string                `json:"name" yaml:"name"`
	Description   string                `json:"description,omitempty" yaml:"description,omitempty"`
	Nodes         []WorkflowNode        `json:"nodes" yaml:"nodes"`
	Edges         []WorkflowEdge        `json:"edges" yaml:"edges"`
	Layout        map[string]NodeLayout `json:"layout,omitempty" yaml:"layout,omitempty"`
}

// WorkflowNode is a single step in a WorkflowDefinition.
type WorkflowNode struct {
	ID     string            `json:"id" yaml:"id"`
	Type   NodeType          `json:"type" yaml:"type"`
	Label  string            `json:"label,omitempty" yaml:"label,omitempty"`
	Config map[string]string `json:"config,omitempty" yaml:"config,omitempty"`
}

// WorkflowEdge connects two workflow nodes with an optional conditional label.
type WorkflowEdge struct {
	ID        string `json:"id,omitempty" yaml:"id,omitempty"`
	Source    string `json:"source" yaml:"source"`
	Target    string `json:"target" yaml:"target"`
	Condition string `json:"condition,omitempty" yaml:"condition,omitempty"`
}

// NodeLayout holds optional visual coordinates ignored by the Core execution engine.
type NodeLayout struct {
	X float64 `json:"x" yaml:"x"`
	Y float64 `json:"y" yaml:"y"`
}
