package httpapi_test

import (
	"context"
	"net/http"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestAPI_DecideApprovalIsSingleUse(t *testing.T) {
	h := newAPIHarness(t)
	ctx := context.Background()
	proj, err := h.db.CreateProject(ctx, domain.Project{Name: "a", RepoPath: t.TempDir(), DefaultBranch: "main"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	app, err := h.db.CreateApproval(ctx, domain.Approval{ProjectID: proj.ID, GateType: domain.GateWorkflowApproval, Reason: "r"})
	if err != nil {
		t.Fatalf("CreateApproval: %v", err)
	}
	path := "/api/v1/approvals/" + app.ID + "/decide"

	if code, body, _ := h.do(http.MethodPost, path, map[string]any{"decision": "maybe"}, nil); code != http.StatusBadRequest {
		t.Fatalf("invalid decision: got %d %v", code, body)
	}
	if code, _, _ := h.do(http.MethodPost, "/api/v1/approvals/missing/decide", map[string]any{"decision": "approved"}, nil); code != http.StatusNotFound {
		t.Fatalf("missing approval: got %d", code)
	}
	code, body, _ := h.do(http.MethodPost, path, map[string]any{"decision": "rejected"}, nil)
	if code != http.StatusOK || body["status"] != "rejected" {
		t.Fatalf("first decision: got %d %v", code, body)
	}

	// A decided approval must never be flipped or replayed (it would resume/cancel work twice).
	code, body, _ = h.do(http.MethodPost, path, map[string]any{"decision": "approved"}, nil)
	if code != http.StatusConflict || body["code"] != "already_decided" {
		t.Fatalf("second decision must conflict: got %d %v", code, body)
	}
	got, err := h.db.GetApproval(ctx, app.ID)
	if err != nil || got.Status != domain.ApprovalRejected {
		t.Fatalf("approval status changed after conflict: %+v err=%v", got, err)
	}
}

func TestAPI_UpsertPolicyValidatesInput(t *testing.T) {
	h := newAPIHarness(t)
	cases := []map[string]any{
		{"scope": "global", "name": "p"},
		{"scope": "global", "name": "p", "autonomy_mode": "yolo"},
	}
	for _, body := range cases {
		code, resp, _ := h.do(http.MethodPut, "/api/v1/policies", body, nil)
		if code != http.StatusBadRequest || resp["code"] != "validation_error" {
			t.Fatalf("body %v: got %d %v", body, code, resp)
		}
	}
	code, resp, _ := h.do(http.MethodPut, "/api/v1/policies",
		map[string]any{"scope": "global", "name": "p", "autonomy_mode": "manual"}, nil)
	if code != http.StatusOK || resp["autonomy_mode"] != "manual" {
		t.Fatalf("valid policy: got %d %v", code, resp)
	}
}

func TestAPI_TrustCapabilityRejectsUnknownStatus(t *testing.T) {
	h := newAPIHarness(t)
	code, resp, _ := h.do(http.MethodPost, "/api/v1/capabilities/any/trust",
		map[string]any{"trust_status": "super_trusted"}, nil)
	if code != http.StatusBadRequest || resp["code"] != "validation_error" {
		t.Fatalf("got %d %v", code, resp)
	}
}
