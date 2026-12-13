ALTER TABLE notes
    ADD COLUMN IF NOT EXISTS title         VARCHAR(200),
    ADD COLUMN IF NOT EXISTS color         VARCHAR(20) NOT NULL DEFAULT 'default',
    ADD COLUMN IF NOT EXISTS pinned        BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS display_order INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_notes_issue_order
    ON notes(issue_id, pinned DESC, display_order ASC, id ASC);