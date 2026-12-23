-- name: InsertAuditLog :one
INSERT INTO audit_logs (
    id, project_id, actor, resource, action, policy_decision,
    approval_id, result, detail, correlation_id, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: ListAuditLogs :many
SELECT * FROM audit_logs
WHERE (? = '' OR project_id = ?)
ORDER BY created_at DESC
LIMIT ?;
