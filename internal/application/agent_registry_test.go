package application_test

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

func TestAgentRegistry_DetectHealthAndFallbacks(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, filepath.Join(t.TempDir(), "reg.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())

	agents, err := reg.DetectAll(ctx)
	if err != nil {
		t.Fatalf("DetectAll: %v", err)
	}
	if len(agents) != 1 || agents[0].ID != "mock" || !agents[0].Available {
		t.Fatalf("unexpected detected agents: %+v", agents)
	}

	persisted, err := db.ListAgents(ctx)
	if err != nil || len(persisted) != 1 || persisted[0].ID != "mock" {
		t.Fatalf("expected mock persisted in SQLite, got %+v err=%v", persisted, err)
	}

	hr, err := reg.HealthCheck(ctx, "mock")
	if err != nil || !hr.Healthy {
		t.Fatalf("expected healthy mock, got %+v err=%v", hr, err)
	}

	cands, err := reg.FindFallbackCandidates(ctx, []string{"code", "offline"}, map[string]bool{"claude": true})
	if err != nil || len(cands) != 1 || cands[0].ID != "mock" {
		t.Fatalf("expected mock fallback candidate, got %+v err=%v", cands, err)
	}

	excluded, err := reg.FindFallbackCandidates(ctx, []string{"code"}, map[string]bool{"mock": true})
	if err != nil || len(excluded) != 0 {
		t.Fatalf("expected no candidates when mock excluded, got %+v err=%v", excluded, err)
	}
}

func TestAgentRegistry_DetectAllPreservesConfigJSON(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, filepath.Join(t.TempDir(), "reg-cfg.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	_, err = db.UpsertAgent(ctx, domain.Agent{
		ID:          "mock",
		Name:        "Mock",
		AdapterType: "mock",
		Available:   true,
		Healthy:     true,
		Config:      map[string]string{"binary_path": "/custom/bin", "env:API_KEY": "env://MY_KEY"},
	})
	if err != nil {
		t.Fatalf("seed agent config: %v", err)
	}

	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())
	if _, err := reg.DetectAll(ctx); err != nil {
		t.Fatalf("DetectAll: %v", err)
	}

	persisted, err := db.ListAgents(ctx)
	if err != nil || len(persisted) != 1 {
		t.Fatalf("ListAgents: %+v err=%v", persisted, err)
	}
	if persisted[0].Config["env:API_KEY"] != "env://MY_KEY" {
		t.Fatalf("DetectAll wiped config_json: %+v", persisted[0].Config)
	}
}

func TestAgentRegistry_HealthCheckPersistsStatus(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, filepath.Join(t.TempDir(), "reg-health.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	_, err = db.UpsertAgent(ctx, domain.Agent{
		ID:          "mock",
		Name:        "Mock Agent",
		AdapterType: "mock",
		Available:   false,
		Healthy:     false,
		Config:      map[string]string{"env:KEY": "env://VAL"},
	})
	if err != nil {
		t.Fatalf("seed agent: %v", err)
	}

	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())
	res, err := reg.HealthCheck(ctx, "mock")
	if err != nil || !res.Healthy {
		t.Fatalf("HealthCheck: %+v err=%v", res, err)
	}

	got, err := db.GetAgent(ctx, "mock")
	if err != nil {
		t.Fatalf("GetAgent: %v", err)
	}
	if !got.Healthy || !got.Available || got.Config["env:KEY"] != "env://VAL" {
		t.Fatalf("HealthCheck did not persist healthy status or wiped config: %+v", got)
	}
}
