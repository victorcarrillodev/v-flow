-- name: UpsertAgent :one
INSERT INTO agents (
    id, name, adapter_type, binary_path, version, available, healthy,
    health_detail, network_required, capabilities_json, config_json,
    last_checked_at, created_at, updated_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
ON CONFLICT(id) DO UPDATE SET
    name = excluded.name,
    adapter_type = excluded.adapter_type,
    binary_path = excluded.binary_path,
    version = excluded.version,
    available = excluded.available,
    healthy = excluded.healthy,
    health_detail = excluded.health_detail,
    network_required = excluded.network_required,
    capabilities_json = excluded.capabilities_json,
    config_json = excluded.config_json,
    last_checked_at = excluded.last_checked_at,
    updated_at = excluded.updated_at
RETURNING *;

-- name: GetAgent :one
SELECT * FROM agents WHERE id = ? LIMIT 1;

-- name: ListAgents :many
SELECT * FROM agents ORDER BY id ASC;
