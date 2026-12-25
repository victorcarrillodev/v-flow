package httpapi_test

import (
	"net/http"
	"testing"
)

const validWorkflowYAML = `schema_version: "1.0"
name: api-flow
nodes:
  - id: start
    type: trigger
  - id: done
    type: end
edges:
  - source: start
    target: done
`

const cyclicWorkflowYAML = `schema_version: "1.0"
name: cyclic
nodes:
  - id: a
    type: task
  - id: b
    type: task
edges:
  - source: a
    target: b
  - source: b
    target: a
`

func TestAPI_ProjectLifecycle(t *testing.T) {
	h := newAPIHarness(t)

	code, body, _ := h.do(http.MethodPost, "/api/v1/projects", map[string]any{"name": ""}, nil)
	if code != http.StatusBadRequest || body["code"] != "validation_error" {
		t.Fatalf("missing fields: got %d %v", code, body)
	}

	code, body, _ = h.do(http.MethodPost, "/api/v1/projects",
		map[string]any{"name": "demo", "repo_path": t.TempDir(), "default_branch": "trunk"}, nil)
	if code != http.StatusCreated || body["default_branch"] != "trunk" {
		t.Fatalf("create: got %d %v", code, body)
	}
	id, _ := body["id"].(string)

	if code, body, _ = h.do(http.MethodGet, "/api/v1/projects/"+id, nil, nil); code != http.StatusOK || body["name"] != "demo" {
		t.Fatalf("get: got %d %v", code, body)
	}
	if code, _, _ = h.do(http.MethodDelete, "/api/v1/projects/"+id, nil, nil); code != http.StatusNoContent {
		t.Fatalf("delete: got %d", code)
	}
	if code, body, _ = h.do(http.MethodGet, "/api/v1/projects/"+id, nil, nil); code != http.StatusNotFound || body["code"] != "not_found" {
		t.Fatalf("get after delete: got %d %v", code, body)
	}
	if code, _, _ = h.do(http.MethodDelete, "/api/v1/projects/"+id, nil, nil); code != http.StatusNotFound {
		t.Fatalf("double delete: got %d", code)
	}
}

func TestAPI_WorkflowLifecycleAndValidation(t *testing.T) {
	h := newAPIHarness(t)
	_, proj, _ := h.do(http.MethodPost, "/api/v1/projects", map[string]any{"name": "wf", "repo_path": t.TempDir()}, nil)
	projectID, _ := proj["id"].(string)

	bad := []struct {
		name, yaml, wantCode string
	}{
		{"malformed yaml", "nodes: [", "invalid_yaml"},
		{"cyclic graph", cyclicWorkflowYAML, "invalid_workflow"},
	}
	for _, tc := range bad {
		code, body, _ := h.do(http.MethodPost, "/api/v1/workflows",
			map[string]any{"project_id": projectID, "name": "x", "definition_yaml": tc.yaml}, nil)
		if code != http.StatusBadRequest || body["code"] != tc.wantCode {
			t.Fatalf("%s: got %d %v", tc.name, code, body)
		}
	}

	code, wf, _ := h.do(http.MethodPost, "/api/v1/workflows",
		map[string]any{"project_id": projectID, "name": "flow", "definition_yaml": validWorkflowYAML}, nil)
	if code != http.StatusCreated {
		t.Fatalf("create workflow: got %d %v", code, wf)
	}
	wfID, _ := wf["id"].(string)

	code, val, _ := h.do(http.MethodPost, "/api/v1/workflows/"+wfID+"/validate", nil, nil)
	if code != http.StatusOK || val["valid"] != true {
		t.Fatalf("validate: got %d %v", code, val)
	}

	code, upd, _ := h.do(http.MethodPut, "/api/v1/workflows/"+wfID,
		map[string]any{"name": "flow-v2", "definition_yaml": validWorkflowYAML}, nil)
	if code != http.StatusOK || upd["name"] != "flow-v2" {
		t.Fatalf("update: got %d %v", code, upd)
	}
	if v, _ := upd["version"].(float64); v != 2 {
		t.Fatalf("expected version bump to 2, got %v", upd["version"])
	}

	if code, _, _ = h.do(http.MethodPut, "/api/v1/workflows/missing",
		map[string]any{"name": "n", "definition_yaml": validWorkflowYAML}, nil); code != http.StatusNotFound {
		t.Fatalf("update missing: got %d", code)
	}
	if code, _, _ = h.do(http.MethodGet, "/api/v1/workflows/missing", nil, nil); code != http.StatusNotFound {
		t.Fatalf("get missing: got %d", code)
	}

	code, run, _ := h.do(http.MethodPost, "/api/v1/workflows/"+wfID+"/run", map[string]any{}, nil)
	if code != http.StatusBadRequest || run["code"] != "not_configured" {
		t.Fatalf("run without engine must fail closed: got %d %v", code, run)
	}
}
