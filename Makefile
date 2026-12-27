.PHONY: generate-contracts generate-sqlc migrate-up test lint build verify desktop-dev desktop-build

BIN_DIR := bin
VFLOW_BIN := $(BIN_DIR)/vflow
DB_PATH ?= $(HOME)/.local/share/vflow/vflow.db

generate-contracts:
	mkdir -p internal/transport/http/gen packages/api-client/src/gen
	oapi-codegen -config packages/contracts/oapi-codegen.yaml packages/contracts/openapi.yaml
	bun run generate:contracts

generate-sqlc:
	mkdir -p internal/storage/sqlcgen
	sqlc generate

migrate-up:
	mkdir -p $(dir $(DB_PATH))
	goose -dir migrations sqlite3 $(DB_PATH) up

test:
	go test -race ./...
	bun run test
	cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml

lint:
	go vet ./...
	golangci-lint run
	bun run typecheck
	bun run check

build:
	mkdir -p $(BIN_DIR)
	go build -o $(VFLOW_BIN) ./cmd/vflow

verify:
	./scripts/hooks/verify-task.sh --force

desktop-dev:
	./scripts/dev/desktop-dev.sh

desktop-build:
	bun run desktop:build
