-- name: CreateWorkspace :one
INSERT INTO workspaces (
    id, project_id, run_id, repo_path, worktree_path, branch_name,
    base_commit, status, files_changed, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetWorkspaceByRun :one
SELECT * FROM workspaces WHERE run_id = ? LIMIT 1;

-- name: UpdateWorkspaceStatus :exec
UPDATE workspaces
SET status = ?, files_changed = ?, updated_at = ?
WHERE id = ?;
