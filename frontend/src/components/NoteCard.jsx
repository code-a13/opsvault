import { useEffect, useRef, useState } from 'react';
import {
  NOTE_COLORS,
  downloadTextFile,
  parseNoteContent,
  serializeNoteContent
} from '../utils/noteMeta.js';
import NoteEditor from './NoteEditor.jsx';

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

function renderInlineSegments(text, onCopyToken) {
  // Split on `inline code` or https://... URLs
  const regex = /(`[^`]+`|https?:\/\/[^\s]+)/g;
  const parts = [];
  let last = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push(text.slice(last, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      const codeVal = token.slice(1, -1);
      parts.push(
        <button
          key={`${match.index}-code`}
          type="button"
          className="note-kv-chip inline-chip"
          title="Click to copy"
          onClick={() => onCopyToken(codeVal)}
        >
          {codeVal}
        </button>
      );
    } else {
      parts.push(
        <a
          key={`${match.index}-url`}
          className="note-link"
          href={token}
          target="_blank"
          rel="noreferrer"
        >
          {token}
        </a>
      );
    }
    last = match.index + token.length;
  }

  if (last < text.length) {
    parts.push(text.slice(last));
  }
  return parts;
}

function renderInlineText(text, onCopyToken) {
  if (text.includes(' ~ ')) {
    const [left, ...rest] = text.split(' ~ ');
    return (
      <>
        <strong className="note-strong">{renderInlineSegments(left.trim(), onCopyToken)}</strong>
        <span className="note-tilde-sep">→</span>
        <span className="note-muted-inline">
          {renderInlineSegments(rest.join(' ~ ').trim(), onCopyToken)}
        </span>
      </>
    );
  }
  return renderInlineSegments(text, onCopyToken);
}

export default function NoteCard({
  note,
  index,
  settings,
  isDragging,
  isDragOver,
  onDragStart,
  onDragOver,
  onDragLeave,
  onDrop,
  onDragEnd,
  onSave,
  onQuickUpdate,
  onDelete,
  onNotify,
  onRequirePassword
}) {
  const { meta, body } = parseNoteContent(note.content);

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [showColors, setShowColors] = useState(false);

  const colorMenuRef = useRef(null);

  useEffect(() => {
    if (!showColors) return;
    function onOutside(e) {
      if (colorMenuRef.current && !colorMenuRef.current.contains(e.target)) {
        setShowColors(false);
      }
    }
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showColors]);

  const allLines = body.replace(/\r\n/g, '\n').split('\n');
  const maxCollapsed = 14;
  const isLong = allLines.length > maxCollapsed;
  const visibleLines = isLong && !expanded ? allLines.slice(0, maxCollapsed) : allLines;

  // Checklist progress summary
  const checklistStats = allLines.reduce(
    (acc, line) => {
      const m = line.trim().match(/^-\s*\[([ xX])\]\s+/);
      if (m) {
        acc.total += 1;
        if (m[1].toLowerCase() === 'x') acc.done += 1;
      }
      return acc;
    },
    { total: 0, done: 0 }
  );

  function handleCopyAll() {
    const text =
      settings?.copyIncludeTitle && meta.title ? `${meta.title}\n\n${body}` : body;
    navigator.clipboard.writeText(text);
    setCopied(true);
    onNotify?.('Note copied to clipboard');
    setTimeout(() => setCopied(false), 1500);
  }

  function handleCopyToken(val) {
    navigator.clipboard.writeText(val);
    onNotify?.(`Copied "${val}"`);
  }

  function handleDownload() {
    const base = (meta.title || `note-${index + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const text = meta.title ? `${meta.title}\n\n${body}` : body;
    downloadTextFile(`${base || 'note'}.txt`, text);
    onNotify?.('Downloaded .txt');
  }

  async function handleColorChange(nextColor) {
    setShowColors(false);
    if (nextColor === meta.color) return;
    const updatedContent = serializeNoteContent(body, { ...meta, color: nextColor });
    await onQuickUpdate(note.id, updatedContent, 'Color updated');
  }

  async function handleTogglePin() {
    const updatedContent = serializeNoteContent(body, { ...meta, pinned: !meta.pinned });
    await onQuickUpdate(note.id, updatedContent, meta.pinned ? 'Note unpinned' : 'Note pinned to top');
  }

  async function handleToggleChecklistLine(lineIdx) {
    const updatedLines = [...allLines];
    const line = updatedLines[lineIdx];
    if (/^\s*-\s*\[ \]\s+/.test(line)) {
      updatedLines[lineIdx] = line.replace(/^(\s*-\s*)\[ \]/, '$1[x]');
    } else if (/^\s*-\s*\[[xX]\]\s+/.test(line)) {
      updatedLines[lineIdx] = line.replace(/^(\s*-\s*)\[[xX]\]/, '$1[ ]');
    } else {
      return;
    }
    const nextBody = updatedLines.join('\n');
    const updatedContent = serializeNoteContent(nextBody, meta);
    await onQuickUpdate(note.id, updatedContent);
  }

  async function handleSaveEditor({ title, color, pinned, body: nextBody }) {
    setSaving(true);
    try {
      const serialized = serializeNoteContent(nextBody, {
        ...meta,
        title,
        color,
        pinned
      });
      await onSave(note.id, serialized);
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  }

  function renderLineContent(line, idx) {
    const trimmed = line.trim();
    if (!trimmed) return <div key={idx} className="note-spacer" />;

    if (/^-{3,}$/.test(trimmed)) {
      return <hr key={idx} className="note-divider" />;
    }

    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      return (
        <div key={idx} className="note-subheading">
          {headingMatch[1]}
        </div>
      );
    }

    // Interactive checklist: "- [ ] text" or "- [x] text"
    const checkMatch = trimmed.match(/^-\s*\[([ xX])\]\s+(.+)$/);
    if (checkMatch) {
      const checked = checkMatch[1].toLowerCase() === 'x';
      return (
        <div key={idx} className={`note-line-wrap note-check-row ${checked ? 'checked' : ''}`}>
          <label className="note-check-label">
            <input
              type="checkbox"
              checked={checked}
              onChange={() => handleToggleChecklistLine(idx)}
            />
            <span className="note-check-text">
              {renderInlineText(checkMatch[2], handleCopyToken)}
            </span>
          </label>
          {settings?.showLineCopy && (
            <button
              type="button"
              className="line-copy-btn"
              title="Copy line"
              onClick={() => handleCopyToken(checkMatch[2])}
            >
              Copy
            </button>
          )}
        </div>
      );
    }

    // Numbered item: "1) ..." or "4)CMS(Medicare) ~ Direct portal"
    const numMatch = trimmed.match(/^(\d+)[.)]\s*(.+)$/);
    if (numMatch) {
      return (
        <div key={idx} className="note-line-wrap note-num-row">
          <span className="note-num-badge">{numMatch[1]}</span>
          <div className="note-num-text">{renderInlineText(numMatch[2], handleCopyToken)}</div>
          {settings?.showLineCopy && (
            <button
              type="button"
              className="line-copy-btn"
              title="Copy line"
              onClick={() => handleCopyToken(numMatch[2])}
            >
              Copy
            </button>
          )}
        </div>
      );
    }

    // Bullet item
    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      return (
        <div key={idx} className="note-line-wrap note-bullet-row">
          <span className="note-bullet-dot" />
          <div className="note-bullet-text">
            {renderInlineText(bulletMatch[1], handleCopyToken)}
          </div>
          {settings?.showLineCopy && (
            <button
              type="button"
              className="line-copy-btn"
              title="Copy line"
              onClick={() => handleCopyToken(bulletMatch[1])}
            >
              Copy
            </button>
          )}
        </div>
      );
    }

    // Key: Value pair
    if (!/^https?:\/\//i.test(trimmed)) {
      const kvMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9 /_-]{1,28}):\s+(.+)$/);
      if (kvMatch) {
        const key = kvMatch[1].trim();
        const val = kvMatch[2].trim();
        const isUrl = /^https?:\/\/\S+$/i.test(val);
        const isShortCode =
          !isUrl && val.length <= 36 && val.split(/\s+/).length <= 3 && !val.endsWith('.');

        return (
          <div key={idx} className="note-line-wrap note-kv-row">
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
                onClick={() => handleCopyToken(val)}
              >
                {val}
              </button>
            ) : (
              <span className="note-kv-val">{renderInlineText(val, handleCopyToken)}</span>
            )}
            {settings?.showLineCopy && !isShortCode && (
              <button
                type="button"
                className="line-copy-btn"
                title="Copy value"
                onClick={() => handleCopyToken(val)}
              >
                Copy
              </button>
            )}
          </div>
        );
      }
    }

    return (
      <div key={idx} className="note-line-wrap note-para-row">
        <p className="note-para">{renderInlineText(trimmed, handleCopyToken)}</p>
        {settings?.showLineCopy && (
          <button
            type="button"
            className="line-copy-btn"
            title="Copy line"
            onClick={() => handleCopyToken(trimmed)}
          >
            Copy
          </button>
        )}
      </div>
    );
  }

  const timestamp = formatTimestamp(note.updatedAt || note.createdAt);
  const currentSwatch =
    NOTE_COLORS.find((c) => c.key === meta.color)?.swatch || NOTE_COLORS[0].swatch;

  return (
    <article
      draggable={!isEditing}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onDragEnd={onDragEnd}
      className={`issue-note-card note-theme-${meta.color} ${isEditing ? 'editing' : ''} ${
        isDragging ? 'dragging' : ''
      } ${isDragOver ? 'drag-over' : ''}`}
    >
      {isEditing ? (
        <NoteEditor
          initialTitle={meta.title}
          initialColor={meta.color}
          initialPinned={meta.pinned}
          initialBody={body}
          settings={settings}
          submitLabel="Save Note"
          saving={saving}
          onSave={handleSaveEditor}
          onCancel={() => setIsEditing(false)}
          onNotify={onNotify}
        />
      ) : (
        <>
          <div className="issue-note-header">
            <div className="row-gap min-w-0">
              <span className="drag-handle" title="Drag to reorder note">
                ⋮⋮
              </span>
              <span className="note-badge">
                {meta.pinned ? '📌 PINNED' : `NOTE ${index + 1}`}
              </span>
              {meta.title && <strong className="note-card-title truncate">{meta.title}</strong>}
              {checklistStats.total > 0 && (
                <span className="checklist-pill">
                  ✓ {checklistStats.done}/{checklistStats.total}
                </span>
              )}
              {timestamp && <span className="note-date">{timestamp}</span>}
            </div>

            <div className="row-gap shrink-0">
              {/* Quick Color Switcher */}
              <div className="color-menu-wrap" ref={colorMenuRef}>
                <button
                  type="button"
                  className="btn-xs color-trigger"
                  title="Change note color"
                  onClick={() => setShowColors((v) => !v)}
                >
                  <span className="color-mini-dot" style={{ background: currentSwatch }} />
                </button>
                {showColors && (
                  <div className="color-popover">
                    {NOTE_COLORS.map((c) => (
                      <button
                        key={c.key}
                        type="button"
                        className={`color-dot ${meta.color === c.key ? 'active' : ''}`}
                        style={{ background: c.swatch }}
                        title={c.label}
                        onClick={() => handleColorChange(c.key)}
                      />
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                className={`btn-xs ${meta.pinned ? 'btn-xs-active' : ''}`}
                title={meta.pinned ? 'Unpin note' : 'Pin note to top'}
                onClick={handleTogglePin}
              >
                {meta.pinned ? 'Unpin' : 'Pin'}
              </button>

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
                title="Download note as .txt"
                onClick={handleDownload}
              >
                .txt
              </button>

              <button
                type="button"
                className="btn-xs"
                onClick={() =>
                  onRequirePassword(`Edit ${meta.title || `Note ${index + 1}`}`, () =>
                    setIsEditing(true)
                  )
                }
              >
                Edit
              </button>

              <button
                type="button"
                className="btn-xs danger"
                onClick={() =>
                  onRequirePassword(
                    `Delete ${meta.title || `Note ${index + 1}`}`,
                    () => onDelete(note.id),
                    true
                  )
                }
              >
                Delete
              </button>
            </div>
          </div>

          <div
            className={`issue-note-body font-${settings?.fontFamily || 'sans'} size-${
              settings?.fontSize || 'md'
            } ${settings?.wordWrap === false ? 'no-wrap-body' : ''}`}
          >
            {visibleLines.map((line, i) => renderLineContent(line, i))}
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