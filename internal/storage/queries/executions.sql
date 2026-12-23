-- name: CreateExecution :one
INSERT INTO executions (id, project_id, workflow_id, name, status, variables_json, error_msg, started_at, completed_at, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetExecution :one
SELECT * FROM executions WHERE id = ? LIMIT 1;

-- name: ListExecutions :many
SELECT * FROM executions
WHERE (? = '' OR project_id = ?)
ORDER BY created_at DESC;

-- name: UpdateExecutionStatus :exec
UPDATE executions
SET status = ?, error_msg = ?, started_at = ?, completed_at = ?, updated_at = ?
WHERE id = ?;

-- name: UpsertWorkflowCheckpoint :exec
INSERT INTO workflow_checkpoints (
    execution_id, completed_json, skipped_json, edge_active_json,
    vars_json, node_runs_json, paused_node_id, approval_id, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(execution_id) DO UPDATE SET
    completed_json = excluded.completed_json,
    skipped_json = excluded.skipped_json,
    edge_active_json = excluded.edge_active_json,
    vars_json = excluded.vars_json,
    node_runs_json = excluded.node_runs_json,
    paused_node_id = excluded.paused_node_id,
    approval_id = excluded.approval_id,
    updated_at = excluded.updated_at;

-- name: GetWorkflowCheckpoint :one
SELECT * FROM workflow_checkpoints WHERE execution_id = ? LIMIT 1;

-- name: DeleteWorkflowCheckpoint :exec
DELETE FROM workflow_checkpoints WHERE execution_id = ?;
