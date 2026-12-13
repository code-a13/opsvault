import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Placeholder from '@tiptap/extension-placeholder';
import {
  NOTE_COLORS,
  NOTE_TEMPLATES,
  downloadTextFile,
  htmlToPlainText,
  normalizeToHtml
} from '../utils/noteMeta.js';

export default function NoteEditor({
  initialTitle = '',
  initialColor = 'default',
  initialPinned = false,
  initialContent = '',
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
  const [fullscreen, setFullscreen] = useState(false);

  const editor = useEditor({
    extensions: [
      StarterKit.configure({
        heading: { levels: [2, 3] }
      }),
      Underline,
      TaskList,
      TaskItem.configure({ nested: true }),
      Placeholder.configure({
        placeholder: 'Write clear steps, root cause, payer IDs, or checklists...'
      })
    ],
    content: normalizeToHtml(initialContent),
    editorProps: {
      attributes: {
        class: 'tiptap-editor-content'
      },
      handleKeyDown: (_, event) => {
        if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
          event.preventDefault();
          handleSubmit();
          return true;
        }
        if (event.key === 'Escape') {
          if (fullscreen) {
            setFullscreen(false);
          } else {
            onCancel?.();
          }
          return true;
        }
        return false;
      }
    }
  });

  async function handleSubmit() {
    if (!editor || saving) return;
    const plain = editor.getText().trim();
    if (!plain) {
      onNotify?.('Note cannot be empty');
      return;
    }
    await onSave({
      title: title.trim(),
      color,
      pinned,
      content: editor.getHTML()
    });
    setFullscreen(false);
  }

  function handleApplyTemplate(tpl) {
    if (!editor) return;
    if (!title.trim()) setTitle(tpl.title);
    setColor(tpl.color);
    editor.commands.setContent(tpl.html);
    editor.commands.focus('end');
  }

  function handleCopyClean() {
    if (!editor) return;
    const bodyText = htmlToPlainText(editor.getHTML());
    const text = title.trim() ? `${title.trim()}\n\n${bodyText}` : bodyText;
    navigator.clipboard.writeText(text);
    onNotify?.('Copied clean text');
  }

  function handleDownload() {
    if (!editor) return;
    const bodyText = htmlToPlainText(editor.getHTML());
    const text = title.trim() ? `${title.trim()}\n\n${bodyText}` : bodyText;
    const fname = (title.trim() || 'opsvault-note')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    downloadTextFile(`${fname || 'note'}.txt`, text);
    onNotify?.('Downloaded .txt');
  }

  // Prevents toolbar buttons from stealing focus out of the editor
  function toolBtn(label, tooltip, active, onClick, disabled = false) {
    return (
      <button
        type="button"
        className={`np-btn ${active ? 'active' : ''}`}
        title={tooltip}
        disabled={disabled}
        onMouseDown={(e) => {
          e.preventDefault();
          onClick();
        }}
      >
        {label}
      </button>
    );
  }

  const wordCount = editor
    ? editor
        .getText()
        .trim()
        .split(/\s+/)
        .filter(Boolean).length
    : 0;

  const shell = (
    <div className={`notepad-shell note-theme-${color} ${fullscreen ? 'is-fullscreen' : ''}`}>
      {/* Title, Color & Pin Header */}
      <div className="notepad-titlebar">
        <input
          className="notepad-title-input"
          placeholder="Note title (optional, e.g. Clearinghouse Default Payer IDs)"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <div className="row-gap shrink-0">
          <div className="color-dots" title="Card color">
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
          >
            {pinned ? '📌 Pinned' : '📌 Pin'}
          </button>
          <button
            type="button"
            className={`btn-xs ${fullscreen ? 'btn-xs-active' : ''}`}
            onClick={() => setFullscreen((v) => !v)}
          >
            {fullscreen ? 'Exit Full' : '⤢ Expand'}
          </button>
        </div>
      </div>

      {/* Rich Text Toolbar */}
      {editor && (
        <div className="notepad-toolbar">
          <div className="notepad-tool-group">
            {toolBtn('↶', 'Undo (Ctrl+Z)', false, () => editor.chain().focus().undo().run(), !editor.can().undo())}
            {toolBtn('↷', 'Redo (Ctrl+Y)', false, () => editor.chain().focus().redo().run(), !editor.can().redo())}
          </div>

          <div className="np-sep" />

          <div className="notepad-tool-group">
            {toolBtn(<strong>B</strong>, 'Bold (Ctrl+B)', editor.isActive('bold'), () =>
              editor.chain().focus().toggleBold().run()
            )}
            {toolBtn(<em>I</em>, 'Italic (Ctrl+I)', editor.isActive('italic'), () =>
              editor.chain().focus().toggleItalic().run()
            )}
            {toolBtn(<u>U</u>, 'Underline (Ctrl+U)', editor.isActive('underline'), () =>
              editor.chain().focus().toggleUnderline().run()
            )}
            {toolBtn(<s>S</s>, 'Strikethrough', editor.isActive('strike'), () =>
              editor.chain().focus().toggleStrike().run()
            )}
            {toolBtn('H2', 'Section Heading', editor.isActive('heading', { level: 2 }), () =>
              editor.chain().focus().toggleHeading({ level: 2 }).run()
            )}
            {toolBtn('H3', 'Subheading', editor.isActive('heading', { level: 3 }), () =>
              editor.chain().focus().toggleHeading({ level: 3 }).run()
            )}
          </div>

          <div className="np-sep" />

          <div className="notepad-tool-group">
            {toolBtn('• List', 'Bullet list', editor.isActive('bulletList'), () =>
              editor.chain().focus().toggleBulletList().run()
            )}
            {toolBtn('1. List', 'Numbered list', editor.isActive('orderedList'), () =>
              editor.chain().focus().toggleOrderedList().run()
            )}
            {toolBtn('☑ Tasks', 'Interactive checklist', editor.isActive('taskList'), () =>
              editor.chain().focus().toggleTaskList().run()
            )}
          </div>

          <div className="np-sep" />

          <div className="notepad-tool-group">
            {toolBtn(
              'ID / Code',
              'Highlight selected ID/value as click-to-copy pill (zero quotes)',
              editor.isActive('code'),
              () => editor.chain().focus().toggleCode().run()
            )}
            {toolBtn('Block', 'Code / Log block', editor.isActive('codeBlock'), () =>
              editor.chain().focus().toggleCodeBlock().run()
            )}
            {toolBtn('Quote', 'Callout / Quote', editor.isActive('blockquote'), () =>
              editor.chain().focus().toggleBlockquote().run()
            )}
            {toolBtn('―', 'Divider line', false, () =>
              editor.chain().focus().setHorizontalRule().run()
            )}
          </div>

          <div className="np-sep" />

          <div className="notepad-tool-group">
            {toolBtn('Copy', 'Copy clean plain text', false, handleCopyClean)}
            {toolBtn('.txt ↓', 'Download as plain .txt', false, handleDownload)}
          </div>
        </div>
      )}

      {/* Optional Starter Templates */}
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

      {/* Real Rich Editor Canvas */}
      <div className="tiptap-scroll-wrap">
        <EditorContent editor={editor} />
      </div>

      {/* Status Bar & Save */}
      <div className="notepad-statusbar">
        <span className="muted tiny">
          {wordCount} words • Select any Payer ID &amp; click <strong>ID / Code</strong> to make it click-to-copy • Ctrl+Enter to save
        </span>
        <div className="row-gap shrink-0">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => {
              setFullscreen(false);
              onCancel?.();
            }}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={saving}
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
          {shell}
        </div>
      </div>
    );
  }

  return shell;
}