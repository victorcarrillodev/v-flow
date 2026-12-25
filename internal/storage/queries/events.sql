-- name: InsertEvent :one
INSERT INTO events (
    id, timestamp, project_id, execution_id, task_id, run_id,
    actor, type, payload_json, correlation_id
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: ListEventsAfterSeq :many
SELECT * FROM events
WHERE seq > ?
ORDER BY seq ASC
LIMIT ?;

-- name: ListRecentEvents :many
SELECT * FROM (
    SELECT * FROM events
    ORDER BY seq DESC
    LIMIT ?
)
ORDER BY seq ASC;
