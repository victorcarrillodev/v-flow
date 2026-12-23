-- +goose Up
-- +goose StatementBegin
CREATE TRIGGER tasks_ai AFTER INSERT ON tasks BEGIN
    INSERT INTO tasks_fts(task_id, title, description, prompt)
    VALUES (new.id, new.title, new.description, new.prompt);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER tasks_ad AFTER DELETE ON tasks BEGIN
    DELETE FROM tasks_fts WHERE task_id = old.id;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER tasks_au AFTER UPDATE ON tasks BEGIN
    DELETE FROM tasks_fts WHERE task_id = old.id;
    INSERT INTO tasks_fts(task_id, title, description, prompt)
    VALUES (new.id, new.title, new.description, new.prompt);
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER events_ai AFTER INSERT ON events BEGIN
    INSERT INTO events_fts(event_id, type, actor, payload_json)
    VALUES (new.id, new.type, new.actor, new.payload_json);
END;
-- +goose StatementEnd

-- +goose StatementBegin
CREATE TRIGGER capabilities_ai AFTER INSERT ON capabilities BEGIN
    INSERT INTO capabilities_fts(capability_id, name, category, ecosystem, source_path)
    VALUES (new.id, new.name, new.category, new.ecosystem, new.source_path);
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER capabilities_ad AFTER DELETE ON capabilities BEGIN
    DELETE FROM capabilities_fts WHERE capability_id = old.id;
END;
-- +goose StatementEnd
-- +goose StatementBegin
CREATE TRIGGER capabilities_au AFTER UPDATE ON capabilities BEGIN
    DELETE FROM capabilities_fts WHERE capability_id = old.id;
    INSERT INTO capabilities_fts(capability_id, name, category, ecosystem, source_path)
    VALUES (new.id, new.name, new.category, new.ecosystem, new.source_path);
END;
-- +goose StatementEnd

-- +goose Down
DROP TRIGGER IF EXISTS capabilities_au;
DROP TRIGGER IF EXISTS capabilities_ad;
DROP TRIGGER IF EXISTS capabilities_ai;
DROP TRIGGER IF EXISTS events_ai;
DROP TRIGGER IF EXISTS tasks_au;
DROP TRIGGER IF EXISTS tasks_ad;
DROP TRIGGER IF EXISTS tasks_ai;
