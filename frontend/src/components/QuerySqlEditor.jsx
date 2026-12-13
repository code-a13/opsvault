import { useRef, useState } from 'react';
import { formatSql } from '../utils/sqlFormat.js';
import {
  extractSqlVars,
  suggestVarName,
  wrapSelectionAsVar
} from '../utils/sqlVars.js';

export default function QuerySqlEditor({
  heading = '',
  title,
  sql,
  onTitleChange,
  onSqlChange,
  onSubmit,
  onCancel,
  submitLabel = 'Save Query',
  saving = false
}) {
  const textareaRef = useRef(null);
  const [showVarPrompt, setShowVarPrompt] = useState(false);
  const [varNameInput, setVarNameInput] = useState('');
  const [selectionRange, setSelectionRange] = useState({ start: 0, end: 0, preview: '' });

  const detectedVars = extractSqlVars(sql);

  function handleOpenMakeDynamic() {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : sql.length;
    const end = el ? el.selectionEnd : sql.length;
    const selected = sql.slice(start, end);
    setSelectionRange({ start, end, preview: selected });
    setVarNameInput(suggestVarName(sql, start));
    setShowVarPrompt(true);
  }

  function handleApplyDynamicVar(e) {
    if (e) e.preventDefault();
    const { nextSql, cursorPos } = wrapSelectionAsVar(
      sql,
      selectionRange.start,
      selectionRange.end,
      varNameInput
    );
    onSqlChange(nextSql);
    setShowVarPrompt(false);
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) {
        el.focus();
        el.setSelectionRange(cursorPos, cursorPos);
      }
    });
  }

  return (
    <form
      className="card-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {heading && <h4>{heading}</h4>}

      <input
        placeholder="Query title (e.g. Fetch active patients by insurance name)"
        value={title}
        onChange={(e) => onTitleChange(e.target.value)}
        required
      />

      {/* Dynamic Variable Helper Bar */}
      <div className="qedit-toolbar">
        <div className="row-gap" style={{ flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn-xs qvar-make-btn"
            onMouseDown={(e) => {
              // Keep textarea selection intact before reading selectionStart/End
              e.preventDefault();
              handleOpenMakeDynamic();
            }}
            title="Select any value in the SQL below and click to make it dynamic"
          >
            + Make Dynamic {'{{var}}'}
          </button>
          <button
            type="button"
            className="btn-xs"
            onClick={() => onSqlChange(formatSql(sql))}
          >
            Format SQL
          </button>
        </div>
        <span className="muted tiny">
          Select a value (e.g. &apos;PRINCIPAL...&apos;) &amp; click Make Dynamic
        </span>
      </div>

      {showVarPrompt && (
        <div className="qvar-prompt-bar">
          <span className="tiny" style={{ fontWeight: 600 }}>
            {selectionRange.preview
              ? `Replace ${selectionRange.preview.slice(0, 28)}${
                  selectionRange.preview.length > 28 ? '…' : ''
                } with:`
              : 'Insert dynamic field:'}
          </span>
          <input
            autoFocus
            className="qvar-prompt-input"
            placeholder="variable_name (e.g. ins_company_name)"
            value={varNameInput}
            onChange={(e) => setVarNameInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleApplyDynamicVar();
              } else if (e.key === 'Escape') {
                setShowVarPrompt(false);
              }
            }}
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleApplyDynamicVar}
          >
            Insert
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowVarPrompt(false)}
          >
            Cancel
          </button>
        </div>
      )}

      <textarea
        ref={textareaRef}
        rows={7}
        className="sql-textarea"
        placeholder={"SELECT * FROM patient_ins_detail\nWHERE ins_company_name ILIKE '{{ins_company_name}}';"}
        value={sql}
        onChange={(e) => onSqlChange(e.target.value)}
        required
      />

      {detectedVars.length > 0 && (
        <div className="qedit-detected">
          <span className="muted tiny">Dynamic inputs on card:</span>
          {detectedVars.map((v) => (
            <span key={v.key} className="qvar-detected-pill">
              {`{{${v.key}}}`}
            </span>
          ))}
        </div>
      )}

      <div className="row-gap" style={{ justifyContent: 'flex-end' }}>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}