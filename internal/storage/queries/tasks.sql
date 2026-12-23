-- name: CreateTask :one
INSERT INTO tasks (
    id, project_id, execution_id, node_id, key, title, description, prompt,
    acceptance_criteria_json, status, priority, assigned_agent_id, required_caps_json,
    max_retries, retry_count, timeout_seconds, metadata_json, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetTask :one
SELECT * FROM tasks WHERE id = ? LIMIT 1;

-- name: ListTasks :many
SELECT * FROM tasks
WHERE (? = '' OR project_id = ?)
  AND (? = '' OR execution_id = ?)
ORDER BY priority DESC, created_at ASC;

-- name: UpdateTaskStatus :exec
UPDATE tasks
SET status = ?, assigned_agent_id = ?, retry_count = ?, updated_at = ?
WHERE id = ?;

-- name: AddTaskDependency :exec
INSERT OR IGNORE INTO task_dependencies (task_id, depends_on_id) VALUES (?, ?);

-- name: ListTaskDependencies :many
SELECT td.* FROM task_dependencies td
INNER JOIN tasks t ON t.id = td.task_id
WHERE t.execution_id = ?;
