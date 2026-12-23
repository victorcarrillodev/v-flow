-- name: UpsertCapability :one
INSERT INTO capabilities (
    id, project_id, name, category, scope, ecosystem, source_path,
    content_sha256, trust_status, permissions_json, metadata_json, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    category = excluded.category,
    scope = excluded.scope,
    ecosystem = excluded.ecosystem,
    source_path = excluded.source_path,
    content_sha256 = excluded.content_sha256,
    trust_status = excluded.trust_status,
    permissions_json = excluded.permissions_json,
    metadata_json = excluded.metadata_json,
    updated_at = excluded.updated_at
RETURNING *;

-- name: GetCapability :one
SELECT * FROM capabilities WHERE id = ? LIMIT 1;

-- name: ListCapabilities :many
SELECT * FROM capabilities
WHERE (? = '' OR project_id = ?)
ORDER BY ecosystem ASC, category ASC, name ASC;

-- name: UpdateCapabilityTrust :exec
UPDATE capabilities
SET trust_status = ?, updated_at = ?
WHERE id = ?;

-- name: CreateCapabilityBinding :one
INSERT INTO capability_bindings (id, capability_id, target_type, target_id, enabled, created_at)
VALUES (?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: ListCapabilityBindings :many
SELECT * FROM capability_bindings
WHERE capability_id = ?
ORDER BY created_at DESC;
