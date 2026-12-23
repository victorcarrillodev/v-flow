-- name: UpsertPolicy :one
INSERT INTO policies (id, scope, target_id, name, autonomy_mode, rules_json, created_at, updated_at)
VALUES (?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
    scope = excluded.scope,
    target_id = excluded.target_id,
    name = excluded.name,
    autonomy_mode = excluded.autonomy_mode,
    rules_json = excluded.rules_json,
    updated_at = excluded.updated_at
RETURNING *;

-- name: ListPolicies :many
SELECT * FROM policies ORDER BY scope ASC, name ASC;
