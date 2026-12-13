import { useEffect, useMemo, useRef, useState } from 'react';
import {
  NOTE_COLORS,
  downloadTextFile,
  getNoteMeta,
  htmlToPlainText,
  normalizeToHtml,
  sanitizeNoteHtml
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

export default function NoteCard({
  note,
  index,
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
  const meta = getNoteMeta(note);
  const safeHtml = useMemo(() => sanitizeNoteHtml(normalizeToHtml(note.content)), [note.content]);

  const [isEditing, setIsEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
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

  // Count checklist progress from rendered HTML
  const checklistStats = useMemo(() => {
    const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
    const items = doc.querySelectorAll('li[data-type="taskItem"]');
    let done = 0;
    items.forEach((li) => {
      if (li.getAttribute('data-checked') === 'true') done++;
    });
    return { total: items.length, done };
  }, [safeHtml]);

  function handleCopyNote() {
    const plain = htmlToPlainText(note.content);
    navigator.clipboard.writeText(plain);
    setCopied(true);
    onNotify?.('Copied clean text');
    setTimeout(() => setCopied(false), 1500);
  }

  function handleDownload() {
    const plain = htmlToPlainText(note.content);
    const full = meta.title ? `${meta.title}\n\n${plain}` : plain;
    const base = (meta.title || `note-${index + 1}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(`${base || 'note'}.txt`, full);
    onNotify?.('Downloaded .txt');
  }

  async function handleColorChange(nextColor) {
    setShowColors(false);
    if (nextColor === meta.color) return;
    await onQuickUpdate(
      note.id,
      {
        title: meta.title,
        content: safeHtml,
        color: nextColor,
        pinned: meta.pinned,
        displayOrder: note.displayOrder
      },
      'Color saved'
    );
  }

  async function handleTogglePin() {
    await onQuickUpdate(
      note.id,
      {
        title: meta.title,
        content: safeHtml,
        color: meta.color,
        pinned: !meta.pinned,
        displayOrder: note.displayOrder
      },
      meta.pinned ? 'Unpinned' : 'Pinned to top'
    );
  }

  // Click inline <code> pill to copy exact text (no quotes), or click task checkbox to toggle
  async function handleBodyClick(e) {
    const codeEl = e.target.closest('code');
    if (codeEl && !codeEl.closest('pre')) {
      const val = (codeEl.textContent || '').trim();
      if (val) {
        navigator.clipboard.writeText(val);
        onNotify?.(`Copied ${val}`);
      }
      return;
    }

    const checkbox = e.target.closest('li[data-type="taskItem"] input[type="checkbox"]');
    if (checkbox) {
      const container = e.currentTarget;
      const allCheckboxes = [...container.querySelectorAll('li[data-type="taskItem"] input[type="checkbox"]')];
      const clickedIdx = allCheckboxes.indexOf(checkbox);
      if (clickedIdx === -1) return;

      const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
      const items = doc.querySelectorAll('li[data-type="taskItem"]');
      const targetLi = items[clickedIdx];
      if (!targetLi) return;

      const wasChecked = targetLi.getAttribute('data-checked') === 'true';
      targetLi.setAttribute('data-checked', String(!wasChecked));
      const nextHtml = doc.body.innerHTML;

      await onQuickUpdate(note.id, {
        title: meta.title,
        content: nextHtml,
        color: meta.color,
        pinned: meta.pinned,
        displayOrder: note.displayOrder
      });
    }
  }

  async function handleSaveEditor(payload) {
    setSaving(true);
    try {
      await onSave(note.id, {
        ...payload,
        displayOrder: note.displayOrder
      });
      setIsEditing(false);
    } finally {
      setSaving(false);
    }
  }

  const timestamp = formatTimestamp(note.updatedAt || note.createdAt);
  const currentSwatch =
    NOTE_COLORS.find((c) => c.key === meta.color)?.swatch || NOTE_COLORS[0].swatch;

  // Prepare HTML with checked attribute synced on checkboxes for view mode
  const viewHtml = useMemo(() => {
    const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
    doc.querySelectorAll('li[data-type="taskItem"]').forEach((li) => {
      const checked = li.getAttribute('data-checked') === 'true';
      let cb = li.querySelector('input[type="checkbox"]');
      if (!cb) {
        const label = document.createElement('label');
        label.className = 'view-task-box';
        cb = document.createElement('input');
        cb.type = 'checkbox';
        label.appendChild(cb);
        li.insertBefore(label, li.firstChild);
      }
      if (checked) cb.setAttribute('checked', 'checked');
      else cb.removeAttribute('checked');
    });
    return doc.body.innerHTML;
  }, [safeHtml]);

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
          initialContent={safeHtml}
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
              <span className="drag-handle" title="Drag to reorder (saved to DB)">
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
              <div className="color-menu-wrap" ref={colorMenuRef}>
                <button
                  type="button"
                  className="btn-xs color-trigger"
                  title="Change color"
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
                onClick={handleTogglePin}
              >
                {meta.pinned ? 'Unpin' : 'Pin'}
              </button>

              <button
                type="button"
                className={`btn-xs ${copied ? 'btn-xs-success' : ''}`}
                onClick={handleCopyNote}
              >
                {copied ? 'Copied ✓' : 'Copy'}
              </button>

              <button type="button" className="btn-xs" onClick={handleDownload}>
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
            className="issue-note-body rich-note-view"
            onClick={handleBodyClick}
            dangerouslySetInnerHTML={{ __html: viewHtml }}
          />
        </>
      )}
    </article>
  );
}