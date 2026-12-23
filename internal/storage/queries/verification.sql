-- name: InsertVerificationReport :one
INSERT INTO verification_reports (
    id, project_id, run_id, task_id, status, checks_json, summary, artifact_sha, created_at
) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
RETURNING *;

-- name: GetVerificationReportByRun :one
SELECT * FROM verification_reports
WHERE run_id = ?
ORDER BY created_at DESC
LIMIT 1;
