package application_test

import (
	"context"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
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
