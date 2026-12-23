-- name: CreateProject :one
INSERT INTO projects (id, name, repo_path, default_branch, detected_stack_json, config_json, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetProject :one
SELECT * FROM projects WHERE id = ? LIMIT 1;

-- name: GetProjectByRepoPath :one
SELECT * FROM projects WHERE repo_path = ? LIMIT 1;

-- name: ListProjects :many
SELECT * FROM projects ORDER BY created_at DESC;

-- name: DeleteProject :exec
DELETE FROM projects WHERE id = ?;
