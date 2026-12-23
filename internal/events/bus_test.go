package events_test

import (
	"context"
	"path/filepath"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

type testRedactor struct{ needle string }

func (r testRedactor) Redact(in string) string {
	return strings.ReplaceAll(in, r.needle, "[REDACTED]")
}

func TestBus_PersistRedactSubscribeAndReplay(t *testing.T) {
	ctx := context.Background()
	db, err := storage.Open(ctx, filepath.Join(t.TempDir(), "events.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	secret := "my-priv" + "ate-val-123"
	bus := events.NewBus(db, testRedactor{needle: secret})

	sub := bus.Subscribe(8)
	defer sub.Close()

	e1, err := bus.Publish(ctx, domain.Event{
		Actor:   "system",
		Type:    "task.started",
		Payload: map[string]string{"note": "val=" + secret},
	})
	if err != nil {
		t.Fatalf("Publish e1: %v", err)
	}
	if strings.Contains(e1.Payload["note"], secret) {
		t.Fatalf("expected secret redacted, got %q", e1.Payload["note"])
	}

	got := <-sub.Events()
	if got.Seq != e1.Seq {
		t.Fatalf("subscriber got seq %d, want %d", got.Seq, e1.Seq)
	}

	e2, err := bus.Publish(ctx, domain.Event{Actor: "system", Type: "task.done"})
	if err != nil {
		t.Fatalf("Publish e2: %v", err)
	}

	replayed, err := bus.ReplayAfter(ctx, e1.Seq, 10)
	if err != nil || len(replayed) != 1 || replayed[0].Seq != e2.Seq {
		t.Fatalf("unexpected replay: %+v err=%v", replayed, err)
	}
}
