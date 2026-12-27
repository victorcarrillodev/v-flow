package logging

import (
	"context"
	"fmt"
	"io"
	"log/slog"
	"strings"
)

type ctxKey string

const correlationIDKey ctxKey = "correlation_id"

// RedactorFunc scrubs sensitive values from log strings.
type RedactorFunc func(string) string

// WithCorrelationID stores a correlation ID in the context for structured logging.
func WithCorrelationID(ctx context.Context, id string) context.Context {
	return context.WithValue(ctx, correlationIDKey, id)
}

// CorrelationIDFromContext retrieves the correlation ID from ctx, if present.
func CorrelationIDFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	id, ok := ctx.Value(correlationIDKey).(string)
	if !ok {
		return ""
	}
	return id
}

// NewLogger constructs a structured slog.Logger with correlation_id enrichment
// and optional secret redaction on message and string attributes.
func NewLogger(w io.Writer, levelStr, format string, redactor RedactorFunc) *slog.Logger {
	level := parseLevel(levelStr)
	opts := &slog.HandlerOptions{Level: level}
	out := w
	if redactor != nil && w != nil {
		out = &redactingWriter{w: w, redactor: redactor}
	}

	var base slog.Handler
	if strings.EqualFold(format, "text") {
		base = slog.NewTextHandler(out, opts)
	} else {
		base = slog.NewJSONHandler(out, opts)
	}

	return slog.New(&vflowHandler{
		next:     base,
		redactor: redactor,
	})
}

type redactingWriter struct {
	w        io.Writer
	redactor RedactorFunc
}

func (rw *redactingWriter) Write(p []byte) (int, error) {
	redacted := rw.redactor(string(p))
	_, err := io.WriteString(rw.w, redacted)
	if err != nil {
		return 0, err
	}
	return len(p), nil
}

func parseLevel(levelStr string) slog.Level {
	switch strings.ToLower(strings.TrimSpace(levelStr)) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}

type vflowHandler struct {
	next     slog.Handler
	redactor RedactorFunc
}

func (h *vflowHandler) Enabled(ctx context.Context, level slog.Level) bool {
	return h.next.Enabled(ctx, level)
}

func (h *vflowHandler) Handle(ctx context.Context, record slog.Record) error {
	if h.redactor != nil {
		record.Message = h.redactor(record.Message)
	}
	if corrID := CorrelationIDFromContext(ctx); corrID != "" {
		record.AddAttrs(slog.String("correlation_id", corrID))
	}
	if h.redactor != nil {
		redacted := slog.NewRecord(record.Time, record.Level, record.Message, record.PC)
		record.Attrs(func(a slog.Attr) bool {
			redacted.AddAttrs(h.redactAttr(a))
			return true
		})
		return h.next.Handle(ctx, redacted)
	}
	return h.next.Handle(ctx, record)
}

func (h *vflowHandler) WithAttrs(attrs []slog.Attr) slog.Handler {
	out := make([]slog.Attr, len(attrs))
	for i, a := range attrs {
		out[i] = h.redactAttr(a)
	}
	return &vflowHandler{
		next:     h.next.WithAttrs(out),
		redactor: h.redactor,
	}
}

func (h *vflowHandler) WithGroup(name string) slog.Handler {
	return &vflowHandler{
		next:     h.next.WithGroup(name),
		redactor: h.redactor,
	}
}

func (h *vflowHandler) redactAttr(a slog.Attr) slog.Attr {
	if h.redactor == nil {
		return a
	}
	val := a.Value.Resolve()
	switch val.Kind() {
	case slog.KindString:
		return slog.String(a.Key, h.redactor(val.String()))
	case slog.KindGroup:
		group := val.Group()
		out := make([]any, len(group))
		for i, ga := range group {
			out[i] = h.redactAttr(ga)
		}
		return slog.Group(a.Key, out...)
	case slog.KindAny:
		switch v := val.Any().(type) {
		case error:
			return slog.String(a.Key, h.redactor(v.Error()))
		case fmt.Stringer:
			return slog.String(a.Key, h.redactor(v.String()))
		default:
			return slog.Attr{Key: a.Key, Value: val}
		}
	default:
		return slog.Attr{Key: a.Key, Value: val}
	}
}
