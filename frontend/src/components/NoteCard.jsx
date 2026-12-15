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

// Extract operational values (inline code, IPs, Key: Value fields) for 1-click copy
function extractQuickCopyFields(safeHtml) {
  const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
  const results = [];
  const seen = new Set();

  const push = (label, value) => {
    const clean = (value || '').trim().replace(/^["'`]|["'`]$/g, '');
    if (!clean || clean.length > 72 || seen.has(clean)) return;
    seen.add(clean);
    results.push({ label: (label || '').trim(), value: clean });
  };

  // 1. Inline <code> elements
  doc.querySelectorAll('code').forEach((el) => {
    if (el.closest('pre')) return;
    push('', el.textContent);
  });

  // 2. IPv4 addresses & Key: Value lines inside paragraphs / list items
  const ipRegex = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?\b/g;
  const kvRegex = /^([A-Za-z][A-Za-z0-9 _/()-]{1,26}):\s+(.{1,60})$/;

  doc.querySelectorAll('p, li').forEach((el) => {
    const text = (el.textContent || '').trim();
    if (!text) return;

    const ips = text.match(ipRegex);
    if (ips) {
      ips.forEach((ip) => push('IP', ip));
    }

    const kv = text.match(kvRegex);
    if (kv) {
      const key = kv[1].trim();
      const val = kv[2].trim();
      const wordCount = val.split(/\s+/).length;
      if (wordCount <= 5 && !/[.!?]$/.test(val)) {
        push(key, val);
      }
    }
  });

  return results.slice(0, 10);
}

export default function NoteCard({
                                   note,
                                   index,
                                   collapsed = false,
                                   onToggleCollapse,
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
  const [isExpandedModal, setIsExpandedModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedChip, setCopiedChip] = useState('');
  const [showColors, setShowColors] = useState(false);
  const [dragArmed, setDragArmed] = useState(false);

  const colorMenuRef = useRef(null);

  // Release drag arm on mouseup so mouse text selection is never blocked
  useEffect(() => {
    if (!dragArmed) return;
    const clear = () => setDragArmed(false);
    window.addEventListener('mouseup', clear);
    return () => window.removeEventListener('mouseup', clear);
  }, [dragArmed]);

  // Close expanded reader modal on Escape
  useEffect(() => {
    if (!isExpandedModal) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setIsExpandedModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isExpandedModal]);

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

  const checklistStats = useMemo(() => {
    const doc = new DOMParser().parseFromString(safeHtml, 'text/html');
    const items = doc.querySelectorAll('li[data-type="taskItem"]');
    let done = 0;
    items.forEach((li) => {
      if (li.getAttribute('data-checked') === 'true') done++;
    });
    return { total: items.length, done };
  }, [safeHtml]);

  const quickFields = useMemo(() => extractQuickCopyFields(safeHtml), [safeHtml]);

  const collapsedPreview = useMemo(() => {
    const plain = htmlToPlainText(note.content).replace(/\s+/g, ' ').trim();
    return plain.length > 130 ? plain.slice(0, 130) + '…' : plain;
  }, [note.content]);

  function handleCopyNote() {
    const plain = htmlToPlainText(note.content);
    navigator.clipboard.writeText(plain);
    setCopied(true);
    onNotify?.('Copied clean text');
    setTimeout(() => setCopied(false), 1500);
  }

  function handleCopyField(val) {
    navigator.clipboard.writeText(val);
    setCopiedChip(val);
    onNotify?.(`Copied: ${val}`);
    setTimeout(() => setCopiedChip((curr) => (curr === val ? '' : curr)), 1200);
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

  async function handleBodyClick(e) {
    // Click inline <code> pill to copy exact text
    const codeEl = e.target.closest('code');
    if (codeEl && !codeEl.closest('pre')) {
      const val = (codeEl.textContent || '').trim();
      if (val) {
        navigator.clipboard.writeText(val);
        onNotify?.(`Copied ${val}`);
      }
      return;
    }

    // Double-click any <pre> code block to copy full block
    const preEl = e.target.closest('pre');
    if (preEl && e.detail === 2) {
      const val = (preEl.textContent || '').trim();
      if (val) {
        navigator.clipboard.writeText(val);
        onNotify?.('Code block copied');
      }
      return;
    }

    // Interactive checklist toggle
    const checkbox = e.target.closest('li[data-type="taskItem"] input[type="checkbox"]');
    if (checkbox) {
      const container = e.currentTarget;
      const allCheckboxes = [
        ...container.querySelectorAll('li[data-type="taskItem"] input[type="checkbox"]')
      ];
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

  function renderQuickCopyStrip() {
    if (quickFields.length === 0) return null;
    return (
        <div className="iw-quick-copy-bar">
          <span className="iw-qc-label">Quick Copy</span>
          <div className="iw-qc-chips">
            {quickFields.map((f, i) => (
                <button
                    key={`${f.value}-${i}`}
                    type="button"
                    className={`iw-qc-chip ${copiedChip === f.value ? 'copied' : ''}`}
                    title={`Click to copy: ${f.value}`}
                    onClick={() => handleCopyField(f.value)}
                >
                  {f.label && <span className="iw-qc-key">{f.label}:</span>}
                  <span className="iw-qc-val">{copiedChip === f.value ? 'Copied ✓' : f.value}</span>
                </button>
            ))}
          </div>
        </div>
    );
  }

  return (
      <>
        <article
            draggable={!isEditing && dragArmed}
            onDragStart={onDragStart}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            onDragEnd={() => {
              setDragArmed(false);
              onDragEnd?.();
            }}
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
                <span
                    className="drag-handle"
                    title="Drag handle to reorder notes"
                    onMouseDown={() => setDragArmed(true)}
                >
                  ⋮⋮
                </span>
                    {onToggleCollapse && (
                        <button
                            type="button"
                            className="iw-collapse-caret"
                            title={collapsed ? 'Expand note' : 'Collapse note'}
                            onClick={onToggleCollapse}
                        >
                          {collapsed ? '▸' : '▾'}
                        </button>
                    )}
                    <span className="note-badge">
                  {meta.pinned ? '📌 PINNED' : `NOTE ${index + 1}`}
                </span>
                    {meta.title && (
                        <strong className="note-card-title truncate" title={meta.title}>
                          {meta.title}
                        </strong>
                    )}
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
                        className="btn-xs"
                        title="Open note in full-screen reader"
                        onClick={() => setIsExpandedModal(true)}
                    >
                      ⤢
                    </button>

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

                {collapsed ? (
                    <div
                        className="iw-collapsed-preview"
                        onClick={onToggleCollapse}
                        title="Click to expand note"
                    >
                      <span className="muted small truncate">{collapsedPreview || 'Empty note'}</span>
                    </div>
                ) : (
                    <>
                      <div
                          className="issue-note-body rich-note-view"
                          onClick={handleBodyClick}
                          dangerouslySetInnerHTML={{ __html: viewHtml }}
                      />
                      {renderQuickCopyStrip()}
                    </>
                )}
              </>
          )}
        </article>

        {/* Full-Screen Note Reader Modal */}
        {isExpandedModal && (
            <div className="modal-backdrop" onClick={() => setIsExpandedModal(false)}>
              <div
                  className={`iw-note-modal note-theme-${meta.color}`}
                  onClick={(e) => e.stopPropagation()}
              >
                <div className="iw-note-modal-head">
                  <div className="row-gap min-w-0">
                <span className="note-badge">
                  {meta.pinned ? '📌 PINNED' : `NOTE ${index + 1}`}
                </span>
                    <strong className="iw-note-modal-title truncate">
                      {meta.title || `Note ${index + 1}`}
                    </strong>
                    {checklistStats.total > 0 && (
                        <span className="checklist-pill">
                    ✓ {checklistStats.done}/{checklistStats.total}
                  </span>
                    )}
                  </div>
                  <div className="row-gap shrink-0">
                    <button
                        type="button"
                        className={`btn-xs ${copied ? 'btn-xs-success' : ''}`}
                        onClick={handleCopyNote}
                    >
                      {copied ? 'Copied ✓' : 'Copy All'}
                    </button>
                    <button
                        type="button"
                        className="btn-xs"
                        onClick={() => {
                          setIsExpandedModal(false);
                          onRequirePassword(`Edit ${meta.title || `Note ${index + 1}`}`, () =>
                              setIsEditing(true)
                          );
                        }}
                    >
                      Edit
                    </button>
                    <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => setIsExpandedModal(false)}
                    >
                      Close (Esc)
                    </button>
                  </div>
                </div>

                <div
                    className="iw-note-modal-body rich-note-view"
                    onClick={handleBodyClick}
                    dangerouslySetInnerHTML={{ __html: viewHtml }}
                />

                {renderQuickCopyStrip()}
              </div>
            </div>
        )}
      </>
  );
}
