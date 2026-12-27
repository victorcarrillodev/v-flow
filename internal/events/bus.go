package events

import (
	"context"
	"fmt"
	"sync"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Store persists ordered events and replays missed events by sequence number.
type Store interface {
	InsertEvent(ctx context.Context, evt domain.Event) (domain.Event, error)
	ListEventsAfterSeq(ctx context.Context, afterSeq int64, limit int) ([]domain.Event, error)
}

// Bus persists domain events to SQLite, redacts sensitive payloads, and fans out
// ordered events to live subscribers.
type Bus struct {
	store    Store
	redactor domain.SecretRedactor

	pubMu sync.Mutex
	mu    sync.RWMutex
	subs  map[*subscriber]struct{}
}

// NewBus creates a persistent EventBus backed by store.
func NewBus(store Store, redactor domain.SecretRedactor) *Bus {
	return &Bus{
		store:    store,
		redactor: redactor,
		subs:     make(map[*subscriber]struct{}),
	}
}

// Publish redacts, persists, and broadcasts evt to all active subscribers.
func (b *Bus) Publish(ctx context.Context, evt domain.Event) (domain.Event, error) {
	if b.redactor != nil && len(evt.Payload) > 0 {
		redacted := make(map[string]string, len(evt.Payload))
		for k, v := range evt.Payload {
			redacted[k] = b.redactor.Redact(v)
		}
		evt.Payload = redacted
	}

	b.pubMu.Lock()
	defer b.pubMu.Unlock()

	persisted, err := b.store.InsertEvent(ctx, evt)
	if err != nil {
		return domain.Event{}, fmt.Errorf("persist event: %w", err)
	}

	b.mu.RLock()
	for sub := range b.subs {
		select {
		case sub.ch <- persisted:
		default:
			// Slow subscribers recover missed events via ?after_seq= replay.
		}
	}
	b.mu.RUnlock()

	return persisted, nil
}

// Subscribe registers a live subscriber with a bounded buffer.
func (b *Bus) Subscribe(buffer int) domain.EventSubscriber {
	if buffer <= 0 {
		buffer = 64
	}
	sub := &subscriber{
		bus: b,
		ch:  make(chan domain.Event, buffer),
	}
	b.mu.Lock()
	b.subs[sub] = struct{}{}
	b.mu.Unlock()
	return sub
}

// ReplayAfter returns persisted events strictly after afterSeq.
func (b *Bus) ReplayAfter(ctx context.Context, afterSeq int64, limit int) ([]domain.Event, error) {
	return b.store.ListEventsAfterSeq(ctx, afterSeq, limit)
}

type subscriber struct {
	bus  *Bus
	ch   chan domain.Event
	once sync.Once
}

func (s *subscriber) Events() <-chan domain.Event {
	return s.ch
}

func (s *subscriber) Close() {
	s.once.Do(func() {
		s.bus.mu.Lock()
		delete(s.bus.subs, s)
		s.bus.mu.Unlock()
		close(s.ch)
	})
}
