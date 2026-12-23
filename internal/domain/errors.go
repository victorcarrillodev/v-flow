package domain

import "errors"

// Sentinel errors returned by domain rules, validators, and port implementations.
var (
	ErrNotFound          = errors.New("not found")
	ErrInvalidTransition = errors.New("invalid state transition")
	ErrCycleDetected     = errors.New("dependency cycle detected")
	ErrInvalidWorkflow   = errors.New("invalid workflow definition")
	ErrDirtyWorkingTree  = errors.New("dirty working tree")
	ErrApprovalRequired  = errors.New("human approval required")
	ErrConflict          = errors.New("resource conflict")
	ErrValidation        = errors.New("validation failed")
	ErrUnauthorized      = errors.New("unauthorized")
	ErrAgentUnavailable  = errors.New("agent unavailable")
	ErrQuarantined       = errors.New("capability is quarantined")
)
