import { useEffect, useRef, useState } from 'react';
import {
  NOTE_COLORS,
  NOTE_TEMPLATES,
  downloadTextFile
} from '../utils/noteMeta.js';

export default function NoteEditor({
  initialTitle = '',
  initialColor = 'default',
  initialPinned = false,
  initialBody = '',
  settings,
  draftKey = '',
  submitLabel = 'Save Note',
  saving = false,
  showTemplates = false,
  onSave,
  onCancel,
  onNotify
}) {
  const [title, setTitle] = useState(initialTitle);
  const [color, setColor] = useState(initialColor);
  const [pinned, setPinned] = useState(initialPinned);
  const [body, setBody] = useState(initialBody);

  // Local notepad editor preferences (override global settings for current edit)
  const [fontFamily, setFontFamily] = useState(settings?.fontFamily || 'sans');
  const [fontSize, setFontSize] = useState(settings?.fontSize || 'md');
  const [wordWrap, setWordWrap] = useState(settings?.wordWrap ?? true);
  const [fullscreen, setFullscreen] = useState(false);

  // Find & Replace bar
  const [showFind, setShowFind] = useState(false);
  const [findText, setFindText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [matchCase, setMatchCase] = useState(false);

  // Undo / Redo stack
  const [history, setHistory] = useState([initialBody]);
  const [histIdx, setHistIdx] = useState(0);
  const [draftSavedAt, setDraftSavedAt] = useState('');

  const textareaRef = useRef(null);

  // Restore draft for new notes if present
  useEffect(() => {
    if (!draftKey) return;
    try {
      const saved = localStorage.getItem(draftKey);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.body || parsed.title) {
          setTitle(parsed.title || '');
          setColor(parsed.color || 'default');
          setPinned(Boolean(parsed.pinned));
          setBody(parsed.body || '');
          setHistory([parsed.body || '']);
          setHistIdx(0);
          setDraftSavedAt('Draft restored');
        }
      }
    } catch {
      // ignore
    }
  }, [draftKey]);

  // Auto-save draft for new notes
  useEffect(() => {
    if (!draftKey) return;
    const t = setTimeout(() => {
      try {
        if (!body.trim() && !title.trim()) {
          localStorage.removeItem(draftKey);
          setDraftSavedAt('');
        } else {
          localStorage.setItem(draftKey, JSON.stringify({ title, color, pinned, body }));
          setDraftSavedAt('Draft auto-saved');
        }
      } catch {
        // ignore
      }
    }, 350);
    return () => clearTimeout(t);
  }, [draftKey, title, color, pinned, body]);

  function pushBody(nextBody) {
    setBody(nextBody);
    setHistory((prev) => {
      const sliced = prev.slice(0, histIdx + 1);
      if (sliced[sliced.length - 1] === nextBody) return sliced;
      const updated = [...sliced, nextBody].slice(-50);
      setHistIdx(updated.length - 1);
      return updated;
    });
  }

  function handleUndo() {
    if (histIdx <= 0) return;
    const nextIdx = histIdx - 1;
    setHistIdx(nextIdx);
    setBody(history[nextIdx]);
  }

  function handleRedo() {
    if (histIdx >= history.length - 1) return;
    const nextIdx = histIdx + 1;
    setHistIdx(nextIdx);
    setBody(history[nextIdx]);
  }

  function insertAtCursor(before, after = '', placeholder = '') {
    const el = textareaRef.current;
    if (!el) {
      pushBody(`${body}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = body.slice(start, end) || placeholder;
    const next = body.slice(0, start) + before + selected + after + body.slice(end);
    pushBody(next);

    requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      const cursorEnd = cursorStart + selected.length;
      el.setSelectionRange(cursorStart, cursorEnd);
    });
  }

  function insertLinePrefix(prefix) {
    const el = textareaRef.current;
    if (!el) {
      pushBody(`${body}\n${prefix}`);
      return;
    }
    const start = el.selectionStart;
    const lineStart = body.lastIndexOf('\n', start - 1) + 1;
    const next = body.slice(0, lineStart) + prefix + body.slice(lineStart);
    pushBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + prefix.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleInsertTimestamp() {
    const stamp = new Date().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    insertAtCursor(`[${stamp}] `);
  }

  function handleApplyTemplate(tpl) {
    if (!title.trim()) setTitle(tpl.title);
    setColor(tpl.color);
    pushBody(body.trim() ? `${body.trim()}\n\n${tpl.body}` : tpl.body);
    onNotify?.(`Applied "${tpl.label}" template`);
  }

  function getFindMatchesCount() {
    if (!findText) return 0;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');
    return (body.match(regex) || []).length;
  }

  function handleReplaceNext() {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? '' : 'i');
    if (!regex.test(body)) {
      onNotify?.('No match found');
      return;
    }
    pushBody(body.replace(regex, replaceText));
  }

  function handleReplaceAll() {
    if (!findText) return;
    const escaped = findText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(escaped, matchCase ? 'g' : 'gi');
    const count = (body.match(regex) || []).length;
    if (count === 0) {
      onNotify?.('No matches found');
      return;
    }
    pushBody(body.replace(regex, replaceText));
    onNotify?.(`Replaced ${count} occurrence${count > 1 ? 's' : ''}`);
  }

  function handleCopyDraft() {
    const text = title.trim() ? `${title.trim()}\n\n${body}` : body;
    navigator.clipboard.writeText(text);
    onNotify?.('Draft copied to clipboard');
  }

  function handleDownloadTxt() {
    const safeName = (title.trim() || 'opsvault-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const content = title.trim() ? `${title.trim()}\n${'='.repeat(title.trim().length)}\n\n${body}` : body;
    downloadTextFile(`${safeName || 'note'}.txt`, content);
    onNotify?.('Downloaded .txt file');
  }

  function handleKeyDown(e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      handleSubmit();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
      e.preventDefault();
      setShowFind((v) => !v);
    } else if (e.key === 'Escape') {
      if (fullscreen) {
        setFullscreen(false);
      } else {
        onCancel?.();
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      insertAtCursor('  ');
    }
  }

  async function handleSubmit(e) {
    if (e) e.preventDefault();
    if (!body.trim() || saving) return;
    await onSave({
      title: title.trim(),
      color,
      pinned,
      body: body.trim()
    });
    if (draftKey) {
      try {
        localStorage.removeItem(draftKey);
      } catch {
        // ignore
      }
    }
    setFullscreen(false);
  }

  const linesCount = body ? body.split('\n').length : 0;
  const wordsCount = body.trim() ? body.trim().split(/\s+/).length : 0;
  const charsCount = body.length;
  const matchCount = showFind ? getFindMatchesCount() : 0;

  const editorInner = (
    <div className={`notepad-shell note-theme-${color} ${fullscreen ? 'is-fullscreen' : ''}`}>
      {/* Row 1: Title, Color Swatches & Pin */}
      <div className="notepad-titlebar">
        <input
          className="notepad-title-input"
          placeholder="Note title (optional, e.g. Clearinghouse Default Payer IDs)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <div className="row-gap shrink-0">
          <div className="color-dots" title="Note color">
            {NOTE_COLORS.map((c) => (
              <button
                key={c.key}
                type="button"
                className={`color-dot ${color === c.key ? 'active' : ''}`}
                style={{ background: c.swatch }}
                title={c.label}
                onClick={() => setColor(c.key)}
              />
            ))}
          </div>
          <button
            type="button"
            className={`btn-xs ${pinned ? 'btn-xs-active' : ''}`}
            onClick={() => setPinned((v) => !v)}
            title="Pin note to top"
          >
            {pinned ? '📌 Pinned' : '📌 Pin'}
          </button>
          <button
            type="button"
            className={`btn-xs ${fullscreen ? 'btn-xs-active' : ''}`}
            onClick={() => setFullscreen((v) => !v)}
            title="Toggle fullscreen notepad"
          >
            {fullscreen ? 'Exit Full' : '⤢ Expand'}
          </button>
        </div>
      </div>

      {/* Row 2: Complete Notepad Toolbar */}
      <div className="notepad-toolbar">
        <div className="notepad-tool-group">
          <button
            type="button"
            className="np-btn"
            disabled={histIdx <= 0}
            onClick={handleUndo}
            title="Undo"
          >
            ↶
          </button>
          <button
            type="button"
            className="np-btn"
            disabled={histIdx >= history.length - 1}
            onClick={handleRedo}
            title="Redo"
          >
            ↷
          </button>
        </div>

        <div className="np-sep" />

        <div className="notepad-tool-group">
          <button type="button" className="np-btn" onClick={() => insertLinePrefix('# ')} title="Heading">
            H
          </button>
          <button type="button" className="np-btn" onClick={() => insertLinePrefix('1) ')} title="Numbered step">
            1)
          </button>
          <button type="button" className="np-btn" onClick={() => insertLinePrefix('- ')} title="Bullet">
            •
          </button>
          <button type="button" className="np-btn" onClick={() => insertLinePrefix('- [ ] ')} title="Checklist item">
            ☐ Task
          </button>
          <button
            type="button"
            className="np-btn"
            onClick={() => insertAtCursor('Key: ', '', 'Value')}
            title="Key: Value copyable row"
          >
            Key:Val
          </button>
          <button
            type="button"
            className="np-btn"
            onClick={() => insertAtCursor('`', '`', 'code')}
            title="Inline click-to-copy chip"
          >
            `Chip`
          </button>
          <button type="button" className="np-btn" onClick={() => insertAtCursor('\n---\n')} title="Divider line">
            ―
          </button>
          <button type="button" className="np-btn" onClick={handleInsertTimestamp} title="Insert current date & time">
            🕒 Time
          </button>
        </div>

        <div className="np-sep" />

        <div className="notepad-tool-group">
          <button
            type="button"
            className={`np-btn ${showFind ? 'active' : ''}`}
            onClick={() => setShowFind((v) => !v)}
            title="Find & Replace (Ctrl+H)"
          >
            Find/Replace
          </button>
          <button
            type="button"
            className={`np-btn ${wordWrap ? 'active' : ''}`}
            onClick={() => setWordWrap((v) => !v)}
            title="Toggle word wrap"
          >
            Wrap
          </button>
          <button
            type="button"
            className={`np-btn ${fontFamily === 'mono' ? 'active' : ''}`}
            onClick={() => setFontFamily((f) => (f === 'mono' ? 'sans' : 'mono'))}
            title="Switch Sans / Monospace font"
          >
            {fontFamily === 'mono' ? 'Mono' : 'Sans'}
          </button>
          <button
            type="button"
            className="np-btn"
            onClick={() =>
              setFontSize((s) => (s === 'sm' ? 'md' : s === 'md' ? 'lg' : 'sm'))
            }
            title="Cycle font size (S / M / L)"
          >
            A{fontSize === 'sm' ? '-' : fontSize === 'lg' ? '+' : ''}
          </button>
          <button type="button" className="np-btn" onClick={handleCopyDraft} title="Copy current text">
            Copy
          </button>
          <button type="button" className="np-btn" onClick={handleDownloadTxt} title="Download as .txt">
            .txt ↓
          </button>
        </div>
      </div>

      {/* Optional Starter Templates Row */}
      {showTemplates && (
        <div className="notepad-templates">
          <span className="muted tiny">Templates:</span>
          {NOTE_TEMPLATES.map((tpl) => (
            <button
              key={tpl.label}
              type="button"
              className="tpl-chip"
              onClick={() => handleApplyTemplate(tpl)}
            >
              + {tpl.label}
            </button>
          ))}
        </div>
      )}

      {/* Optional Find & Replace Bar */}
      {showFind && (
        <div className="notepad-findbar">
          <input
            className="find-input"
            placeholder="Find..."
            value={findText}
            onChange={(e) => setFindText(e.target.value)}
          />
          <input
            className="find-input"
            placeholder="Replace with..."
            value={replaceText}
            onChange={(e) => setReplaceText(e.target.value)}
          />
          <label className="find-check">
            <input
              type="checkbox"
              checked={matchCase}
              onChange={(e) => setMatchCase(e.target.checked)}
            />
            Aa
          </label>
          <span className="muted tiny">{matchCount} found</span>
          <button type="button" className="btn-xs" onClick={handleReplaceNext}>
            Replace
          </button>
          <button type="button" className="btn-xs" onClick={handleReplaceAll}>
            All
          </button>
          <button type="button" className="btn-xs" onClick={() => setShowFind(false)}>
            ✕
          </button>
        </div>
      )}

      {/* Textarea */}
      <textarea
        ref={textareaRef}
        autoFocus
        className={`note-textarea notepad-area font-${fontFamily} size-${fontSize} ${
          wordWrap ? 'wrap-on' : 'wrap-off'
        }`}
        rows={fullscreen ? 22 : Math.min(18, Math.max(7, body.split('\n').length + 2))}
        value={body}
        onChange={(e) => pushBody(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          'Write notes, SOP steps, or default payer IDs...\n\nTip: Use - [ ] for checklists, `code` for copy chips, or Key: Value rows.'
        }
      />

      {/* Notepad Status Bar & Actions */}
      <div className="notepad-statusbar">
        <div className="row-gap muted tiny" style={{ flexWrap: 'wrap' }}>
          <span>Ln {linesCount}</span>
          <span>•</span>
          <span>{wordsCount} words</span>
          <span>•</span>
          <span>{charsCount} chars</span>
          <span>•</span>
          <span>Ctrl+Enter save • Ctrl+H find</span>
          {draftSavedAt && <span className="draft-pill">{draftSavedAt}</span>}
        </div>
        <div className="row-gap shrink-0">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              if (draftKey && !body.trim()) localStorage.removeItem(draftKey);
              setFullscreen(false);
              onCancel?.();
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving || !body.trim()}
            onClick={handleSubmit}
          >
            {saving ? 'Saving...' : submitLabel}
          </button>
        </div>
      </div>
    </div>
  );

  if (fullscreen) {
    return (
      <div className="modal-backdrop" onClick={() => setFullscreen(false)}>
        <div className="fullscreen-notepad-wrap" onClick={(e) => e.stopPropagation()}>
          {editorInner}
        </div>
      </div>
    );
  }

  return editorInner;
}