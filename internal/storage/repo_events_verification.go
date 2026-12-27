package storage

import (
	"context"
	"encoding/json"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage/sqlcgen"
)

func (d *DB) InsertEvent(ctx context.Context, evt domain.Event) (domain.Event, error) {
	if evt.ID == "" {
		evt.ID = uuid.NewString()
	}
	if evt.Timestamp.IsZero() {
		evt.Timestamp = time.Now().UTC()
	}
	row, err := d.Queries.InsertEvent(ctx, sqlcgen.InsertEventParams{
		ID:            evt.ID,
		Timestamp:     formatTime(evt.Timestamp),
		ProjectID:     evt.ProjectID,
		ExecutionID:   evt.ExecutionID,
		TaskID:        evt.TaskID,
		RunID:         evt.RunID,
		Actor:         evt.Actor,
		Type:          evt.Type,
		PayloadJson:   marshalJSONString(evt.Payload, "{}"),
		CorrelationID: evt.CorrelationID,
	})
	if err != nil {
		return domain.Event{}, fmt.Errorf("insert event: %w", err)
	}
	return eventFromRow(row), nil
}

func (d *DB) ListEventsAfterSeq(ctx context.Context, afterSeq int64, limit int) ([]domain.Event, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := d.Queries.ListEventsAfterSeq(ctx, sqlcgen.ListEventsAfterSeqParams{
		Seq:   afterSeq,
		Limit: int64(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list events after seq: %w", err)
	}
	out := make([]domain.Event, len(rows))
	for i, r := range rows {
		out[i] = eventFromRow(r)
	}
	return out, nil
}

// ListRecentEvents returns the most recent limit events ordered oldest-to-newest.
func (d *DB) ListRecentEvents(ctx context.Context, limit int) ([]domain.Event, error) {
	if limit <= 0 {
		limit = 250
	}
	rows, err := d.Queries.ListRecentEvents(ctx, int64(limit))
	if err != nil {
		return nil, fmt.Errorf("list recent events: %w", err)
	}
	out := make([]domain.Event, len(rows))
	for i, r := range rows {
		out[i] = eventFromRow(r)
	}
	return out, nil
}

func eventFromRow(r sqlcgen.Event) domain.Event {
	return domain.Event{
		Seq:           r.Seq,
		ID:            r.ID,
		Timestamp:     parseTime(r.Timestamp),
		ProjectID:     r.ProjectID,
		ExecutionID:   r.ExecutionID,
		TaskID:        r.TaskID,
		RunID:         r.RunID,
		Actor:         r.Actor,
		Type:          r.Type,
		Payload:       unmarshalStringMap(r.PayloadJson),
		CorrelationID: r.CorrelationID,
	}
}

func (d *DB) InsertVerificationReport(ctx context.Context, rep domain.VerificationReport) (domain.VerificationReport, error) {
	if rep.ID == "" {
		rep.ID = uuid.NewString()
	}
	now := time.Now().UTC()
	row, err := d.Queries.InsertVerificationReport(ctx, sqlcgen.InsertVerificationReportParams{
		ID:          rep.ID,
		ProjectID:   rep.ProjectID,
		RunID:       rep.RunID,
		TaskID:      rep.TaskID,
		Status:      rep.Status,
		ChecksJson:  marshalJSONString(rep.Checks, "[]"),
		Summary:     rep.Summary,
		ArtifactSha: rep.ArtifactSHA,
		CreatedAt:   formatTime(now),
	})
	if err != nil {
		return domain.VerificationReport{}, fmt.Errorf("insert verification report: %w", err)
	}
	return verificationFromRow(row), nil
}

func verificationFromRow(r sqlcgen.VerificationReport) domain.VerificationReport {
	var checks []domain.VerificationCheck
	_ = json.Unmarshal([]byte(r.ChecksJson), &checks)
	return domain.VerificationReport{
		ID:          r.ID,
		ProjectID:   r.ProjectID,
		RunID:       r.RunID,
		TaskID:      r.TaskID,
		Status:      r.Status,
		Checks:      checks,
		Summary:     r.Summary,
		ArtifactSHA: r.ArtifactSha,
		CreatedAt:   parseTime(r.CreatedAt),
	}
}
