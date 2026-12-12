CREATE TABLE modules (
                         id          BIGSERIAL PRIMARY KEY,
                         name        VARCHAR(120) NOT NULL UNIQUE,
                         slug        VARCHAR(140) NOT NULL UNIQUE,
                         description TEXT,
                         created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE issues (
                        id           BIGSERIAL PRIMARY KEY,
                        module_id    BIGINT NOT NULL REFERENCES modules(id) ON DELETE RESTRICT,
                        account_name VARCHAR(200) NOT NULL,
                        issue_name   VARCHAR(255) NOT NULL,
                        issue_date   DATE NOT NULL DEFAULT CURRENT_DATE,
                        created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                        updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE queries (
                         id            BIGSERIAL PRIMARY KEY,
                         module_id     BIGINT NOT NULL REFERENCES modules(id) ON DELETE RESTRICT,
                         issue_id      BIGINT REFERENCES issues(id) ON DELETE CASCADE,
                         title         VARCHAR(200) NOT NULL,
                         sql_text      TEXT NOT NULL,
                         display_order INT NOT NULL DEFAULT 0,
                         updated_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE notes (
                       id         BIGSERIAL PRIMARY KEY,
                       module_id  BIGINT NOT NULL REFERENCES modules(id) ON DELETE RESTRICT,
                       issue_id   BIGINT REFERENCES issues(id) ON DELETE CASCADE,
                       content    TEXT NOT NULL,
                       created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                       updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE db_tables (
                           id           BIGSERIAL PRIMARY KEY,
                           module_id    BIGINT NOT NULL REFERENCES modules(id) ON DELETE RESTRICT,
                           table_name   VARCHAR(150) NOT NULL,
                           columns_text TEXT NOT NULL DEFAULT '',
                           description  TEXT,
                           updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                           UNIQUE (module_id, table_name)
);

CREATE TABLE table_mappings (
                                id              BIGSERIAL PRIMARY KEY,
                                source_table_id BIGINT NOT NULL REFERENCES db_tables(id) ON DELETE CASCADE,
                                target_table_id BIGINT NOT NULL REFERENCES db_tables(id) ON DELETE CASCADE,
                                relation_type   VARCHAR(20) NOT NULL CHECK (relation_type IN ('1_TO_N', 'N_TO_1', 'N_TO_N')),
                                join_column     VARCHAR(200) NOT NULL,
                                notes           TEXT,
                                CHECK (source_table_id <> target_table_id)
);

CREATE INDEX idx_issues_module_id ON issues(module_id);
CREATE INDEX idx_queries_module_id ON queries(module_id);
CREATE INDEX idx_queries_issue_id ON queries(issue_id);
CREATE INDEX idx_notes_issue_id ON notes(issue_id);
CREATE INDEX idx_db_tables_module_id ON db_tables(module_id);
CREATE INDEX idx_mappings_source ON table_mappings(source_table_id);
CREATE INDEX idx_mappings_target ON table_mappings(target_table_id);