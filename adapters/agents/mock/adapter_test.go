package mock_test

import (
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/contracttest"
	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestMockAdapter_ContractSuite(t *testing.T) {
	contracttest.RunSuite(t, contracttest.SuiteConfig{
		NewAdapter:     func(_ *testing.T) domain.AgentAdapter { return mock.New() },
		NewSlowAdapter: func(_ *testing.T) domain.AgentAdapter { return mock.New() },
		ValidConfig:    map[string]string{"delay_ms": "10"},
		InvalidConfig:  map[string]string{"delay_ms": "not-a-number"},
	})
}
