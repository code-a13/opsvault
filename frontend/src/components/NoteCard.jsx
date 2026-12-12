import { useState } from 'react';

function formatTimestamp(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  });
}

function renderInlineText(text) {
  if (text.includes(' ~ ')) {
    const [left, ...rest] = text.split(' ~ ');
    return (
      <>
        <strong className="note-strong">{left.trim()}</strong>
        <span className="note-tilde-sep">→</span>
        <span className="note-muted-inline">{rest.join(' ~ ').trim()}</span>
      </>
    );
  }
  return text;
}

function renderFormattedLine(line, idx, onCopyToken) {
  const trimmed = line.trim();
  if (!trimmed) {
    return <div key={idx} className="note-spacer" />;
  }

  const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
  if (headingMatch) {
    return (
      <div key={idx} className="note-subheading">
        {headingMatch[1]}
      </div>
    );
  }

  const numMatch = trimmed.match(/^(\d+)[.)]\s*(.+)$/);
  if (numMatch) {
    return (
      <div key={idx} className="note-num-row">
        <span className="note-num-badge">{numMatch[1]}</span>
        <div className="note-num-text">{renderInlineText(numMatch[2])}</div>
      </div>
    );
  }

  const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
  if (bulletMatch) {
    return (
      <div key={idx} className="note-bullet-row">
        <span className="note-bullet-dot" />
        <div className="note-bullet-text">{renderInlineText(bulletMatch[1])}</div>
      </div>
    );
  }

  if (!/^https?:\/\//i.test(trimmed)) {
    const kvMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9 /_-]{1,28}):\s+(.+)$/);
    if (kvMatch) {
      const key = kvMatch[1].trim();
      const val = kvMatch[2].trim();
      const isUrl = /^https?:\/\/\S+$/i.test(val);
      const isShortCode = !isUrl && val.length <= 32 && val.split(/\s+/).length <= 3 && !val.endsWith('.');

      return (
        <div key={idx} className="note-kv-row">
          <span className="note-kv-key">{key}</span>
          {isUrl ? (
            <a className="note-link" href={val} target="_blank" rel="noreferrer">
              {val}
            </a>
          ) : isShortCode ? (
            <button
              type="button"
              className="note-kv-chip"
              title="Click to copy value"
              onClick={() => onCopyToken(val)}
            >
              {val}
            </button>
          ) : (
            <span className="note-kv-val">{val}</span>
          )}
        </div>
      );
    }
  }

  return (
    <p key={idx} className="note-para">
      {renderInlineText(trimmed)}
    </p>
  );
}

export default function NoteCard({ note, index, onSave, onDelete, onNotify, onRequirePassword }) {
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(note.content);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const allLines = note.content.replace(/\r\n/g, '\n').split('\n');
  const maxCollapsed = 14;
  const isLong = allLines.length > maxCollapsed;
  const visibleLines = isLong && !expanded ? allLines.slice(0, maxCollapsed) : allLines;

  function handleCopyAll() {
    navigator.clipboard.writeText(note.content);
    setCopied(true);
    onNotify?.('Note copied to clipboard');
    setTimeout(() => setCopied(false), 1500);
  }

  function handleCopyToken(val) {
    navigator.clipboard.writeText(val);
    onNotify?.(`Copied "${val}"`);
  }

  async function handleSave() {
    if (!draft.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(note.id, draft.trim());
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSave();
    } else if (e.key === 'Escape') {
      setIsEditing(false);
      setDraft(note.content);
    }
  }

  const timestamp = formatTimestamp(note.updatedAt || note.createdAt);

  return (
    <article className={`issue-note-card ${isEditing ? 'editing' : ''}`}>
      <div className="issue-note-header">
        <div className="row-gap min-w-0">
          <span className="note-badge">NOTE {index + 1}</span>
          {timestamp && <span className="note-date">Updated {timestamp}</span>}
        </div>
        {!isEditing && (
          <div className="row-gap shrink-0">
            <button
              type="button"
              className={`btn-xs ${copied ? 'btn-xs-success' : ''}`}
              onClick={handleCopyAll}
            >
              {copied ? 'Copied ✓' : 'Copy'}
            </button>
            <button
              type="button"
              className="btn-xs"
              onClick={() =>
                onRequirePassword(`Edit Note ${index + 1}`, () => {
                  setDraft(note.content);
                  setIsEditing(true);
                })
              }
            >
              Edit
            </button>
            <button
              type="button"
              className="btn-xs danger"
              onClick={() =>
                onRequirePassword(`Delete Note ${index + 1}`, () => onDelete(note.id), true)
              }
            >
              Delete
            </button>
          </div>
        )}
      </div>

      {isEditing ? (
        <div className="issue-note-editor">
          <textarea
            autoFocus
            className="note-textarea"
            rows={Math.min(18, Math.max(6, draft.split('\n').length + 2))}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Write steps, portal details, or payer IDs..."
          />
          <div className="issue-note-editor-footer">
            <span className="muted tiny">Ctrl+Enter to save • Esc to cancel</span>
            <div className="row-gap">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setIsEditing(false);
                  setDraft(note.content);
                }}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={saving || !draft.trim()}
                onClick={handleSave}
              >
                {saving ? 'Saving...' : 'Save Note'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="issue-note-body">
            {visibleLines.map((line, i) => renderFormattedLine(line, i, handleCopyToken))}
          </div>
          {isLong && (
            <button
              type="button"
              className="sql-expand-bar"
              onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? 'Collapse note' : `Show all ${allLines.length} lines`}
            </button>
          )}
        </>
      )}
    </article>
  );
}