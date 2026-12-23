package application

import (
	"context"
	"fmt"
	"sync"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// AgentStore persists detected agent records.
type AgentStore interface {
	UpsertAgent(ctx context.Context, a domain.Agent) (domain.Agent, error)
	ListAgents(ctx context.Context) ([]domain.Agent, error)
}

// AgentRegistry manages all registered provider-agnostic AgentAdapters.
type AgentRegistry struct {
	mu       sync.RWMutex
	adapters map[string]domain.AgentAdapter
	order    []string
	store    AgentStore
}

// NewAgentRegistry creates a registry backed by store.
func NewAgentRegistry(store AgentStore) *AgentRegistry {
	return &AgentRegistry{
		adapters: make(map[string]domain.AgentAdapter),
		store:    store,
	}
}

// Register adds an AgentAdapter keyed by its Descriptor().ID.
func (r *AgentRegistry) Register(adapter domain.AgentAdapter) {
	desc := adapter.Describe()
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.adapters[desc.ID]; !exists {
		r.order = append(r.order, desc.ID)
	}
	r.adapters[desc.ID] = adapter
}

// Get returns the registered adapter for id.
func (r *AgentRegistry) Get(id string) (domain.AgentAdapter, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	ad, ok := r.adapters[id]
	if !ok {
		return nil, fmt.Errorf("%w: agent adapter %q", domain.ErrNotFound, id)
	}
	return ad, nil
}

// DetectAll runs read-only detection across all registered adapters and persists results.
func (r *AgentRegistry) DetectAll(ctx context.Context) ([]domain.Agent, error) {
	r.mu.RLock()
	ids := append([]string(nil), r.order...)
	r.mu.RUnlock()

	now := time.Now().UTC()
	out := make([]domain.Agent, 0, len(ids))
	for _, id := range ids {
		ad, err := r.Get(id)
		if err != nil {
			continue
		}
		desc := ad.Describe()
		det, err := ad.Detect(ctx)
		if err != nil {
			det = domain.DetectResult{Available: false, Detail: err.Error()}
		}
		version := det.Version
		if version == "" {
			version = desc.Version
		}
		agent := domain.Agent{
			ID:              desc.ID,
			Name:            desc.Name,
			AdapterType:     desc.AdapterType,
			BinaryPath:      det.BinaryPath,
			Version:         version,
			Available:       det.Available,
			Healthy:         det.Available,
			HealthDetail:    det.Detail,
			NetworkRequired: desc.NetworkRequired,
			Capabilities:    desc.Capabilities,
			LastCheckedAt:   &now,
		}
		if r.store != nil {
			saved, err := r.store.UpsertAgent(ctx, agent)
			if err != nil {
				return nil, fmt.Errorf("upsert agent %s: %w", id, err)
			}
			agent = saved
		}
		out = append(out, agent)
	}
	return out, nil
}

// HealthCheck runs a non-destructive health check for a registered adapter.
func (r *AgentRegistry) HealthCheck(ctx context.Context, id string) (domain.HealthResult, error) {
	ad, err := r.Get(id)
	if err != nil {
		return domain.HealthResult{}, err
	}
	return ad.HealthCheck(ctx)
}

// FindFallbackCandidates returns available agents supporting requiredCaps, excluding excludeIDs.
func (r *AgentRegistry) FindFallbackCandidates(ctx context.Context, requiredCaps []string, excludeIDs map[string]bool) ([]domain.Agent, error) {
	agents, err := r.DetectAll(ctx)
	if err != nil {
		return nil, err
	}
	candidates := make([]domain.Agent, 0)
	for _, a := range agents {
		if !a.Available || excludeIDs[a.ID] {
			continue
		}
		if hasAllCaps(a.Capabilities, requiredCaps) {
			candidates = append(candidates, a)
		}
	}
	return candidates, nil
}

func hasAllCaps(have, need []string) bool {
	if len(need) == 0 {
		return true
	}
	set := make(map[string]bool, len(have))
	for _, c := range have {
		set[c] = true
	}
	for _, req := range need {
		if !set[req] {
			return false
		}
	}
	return true
}
