-- name: CreateApproval :one
INSERT INTO approvals (
    id, project_id, execution_id, task_id, run_id, gate_type, status,
    risk_level, reason, payload_json, decision_by, decision_note,
    chosen_option, decided_at, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetApproval :one
SELECT * FROM approvals WHERE id = ? LIMIT 1;

-- name: ListApprovals :many
SELECT * FROM approvals
WHERE (? = '' OR status = ?)
ORDER BY created_at DESC;

-- name: DecideApproval :exec
UPDATE approvals
SET status = ?, decision_by = ?, decision_note = ?, chosen_option = ?, decided_at = ?, updated_at = ?
WHERE id = ?;

-- name: DecidePendingApproval :execrows
UPDATE approvals
SET status = ?, decision_by = ?, decision_note = ?, chosen_option = ?, decided_at = ?, updated_at = ?
WHERE id = ? AND status = 'pending';
