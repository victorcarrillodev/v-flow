package migrations

import "embed"

// FS embeds all immutable Goose SQL migrations into the single vflow binary.
//
//go:embed *.sql
var FS embed.FS
