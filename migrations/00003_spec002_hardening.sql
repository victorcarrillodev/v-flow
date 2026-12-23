-- +goose Up
CREATE TABLE IF NOT EXISTS workflow_checkpoints (
    execution_id TEXT PRIMARY KEY REFERENCES executions(id) ON DELETE CASCADE,
    completed_json TEXT NOT NULL DEFAULT '{}',
    skipped_json TEXT NOT NULL DEFAULT '{}',
    edge_active_json TEXT NOT NULL DEFAULT '{}',
    vars_json TEXT NOT NULL DEFAULT '{}',
    node_runs_json TEXT NOT NULL DEFAULT '{}',
    paused_node_id TEXT NOT NULL DEFAULT '',
    approval_id TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

-- +goose Down
DROP TABLE IF EXISTS workflow_checkpoints;
