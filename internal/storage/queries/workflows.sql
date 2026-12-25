-- name: CreateWorkflow :one
INSERT INTO workflows (id, project_id, name, description, schema_version, definition_yaml, version, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetWorkflow :one
SELECT * FROM workflows WHERE id = ? LIMIT 1;

-- name: ListWorkflows :many
SELECT * FROM workflows
WHERE (? = '' OR project_id = ?)
ORDER BY updated_at DESC;

-- name: UpdateWorkflow :one
UPDATE workflows
SET name = ?, description = ?, schema_version = ?, definition_yaml = ?, version = version + 1, updated_at = ?
WHERE id = ?
RETURNING *;
