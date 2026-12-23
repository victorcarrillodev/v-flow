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
