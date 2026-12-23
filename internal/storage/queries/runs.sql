-- name: CreateRun :one
INSERT INTO runs (
    id, project_id, execution_id, task_id, agent_id, workspace_id, attempt, status,
    agent_summary, error_msg, input_tokens, output_tokens, total_tokens,
    estimated_cost_usd, diff_artifact_sha, started_at, completed_at, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetRun :one
SELECT * FROM runs WHERE id = ? LIMIT 1;

-- name: ListRuns :many
SELECT * FROM runs
WHERE (? = '' OR task_id = ?)
  AND (? = '' OR execution_id = ?)
ORDER BY created_at DESC;

-- name: ListRunsByStatuses :many
SELECT * FROM runs
WHERE status IN (sqlc.slice('statuses'))
ORDER BY created_at ASC;

-- name: UpdateRun :exec
UPDATE runs
SET workspace_id = ?, status = ?, agent_summary = ?, error_msg = ?,
    input_tokens = ?, output_tokens = ?, total_tokens = ?, estimated_cost_usd = ?,
    diff_artifact_sha = ?, started_at = ?, completed_at = ?, updated_at = ?
WHERE id = ?;
