import { useRef } from 'react';
import { extractSqlVars, getVarEffectiveValue } from '../utils/sqlVars.js';

export default function QueryVarBar({
  sql,
  values = {},
  onChangeValue,
  onClearAll,
  onCopyFilled,
  onNotify,
  compact = false
}) {
  const vars = extractSqlVars(sql);
  const inputRefs = useRef([]);

  if (vars.length === 0) return null;

  const filledCount = vars.filter((v) => getVarEffectiveValue(v, values) !== '').length;
  const allFilled = filledCount === vars.length;
  const hasAnyTyped = vars.some((v) => (values[v.key] || '') !== '');

  async function handlePasteField(varKey, idx) {
    try {
      const clip = await navigator.clipboard.readText();
      if (!clip) {
        onNotify?.('Clipboard is empty');
        return;
      }
      onChangeValue(varKey, clip.trim());
      inputRefs.current[idx]?.focus();
    } catch {
      onNotify?.('Press Ctrl+V inside the box to paste');
      inputRefs.current[idx]?.focus();
    }
  }

  function handleKeyDown(e, idx) {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (idx < vars.length - 1) {
        inputRefs.current[idx + 1]?.focus();
      } else {
        onCopyFilled?.();
      }
    }
  }

  return (
    <div className={`qvar-bar ${compact ? 'compact' : ''}`}>
      <div className="qvar-top">
        <div className="row-gap">
          <span className="qvar-label">Fill &amp; Copy</span>
          <span className={`qvar-status ${allFilled ? 'ready' : 'pending'}`}>
            {allFilled ? `All ${vars.length} ready` : `${filledCount}/${vars.length} filled`}
          </span>
        </div>
        <div className="row-gap">
          {hasAnyTyped && (
            <button type="button" className="btn-xs" onClick={onClearAll}>
              Clear
            </button>
          )}
          <button
            type="button"
            className="btn-xs qvar-copy-btn"
            onClick={onCopyFilled}
            title="Copy query with dynamic values filled in"
          >
            Copy Filled SQL
          </button>
        </div>
      </div>

      <div className="qvar-inputs">
        {vars.map((v, idx) => {
          const val = values[v.key] ?? '';
          const isSet = getVarEffectiveValue(v, values) !== '';
          return (
            <div key={v.key} className={`qvar-field ${isSet ? 'filled' : ''}`}>
              <label className="qvar-field-label" title={v.key}>
                {v.key}
              </label>
              <div className="qvar-input-wrap">
                <input
                  ref={(el) => {
                    inputRefs.current[idx] = el;
                  }}
                  className="qvar-input"
                  value={val}
                  placeholder={v.defaultValue ? `Default: ${v.defaultValue}` : `Paste ${v.key}...`}
                  onChange={(e) => onChangeValue(v.key, e.target.value)}
                  onKeyDown={(e) => handleKeyDown(e, idx)}
                />
                {val ? (
                  <button
                    type="button"
                    className="qvar-inline-btn"
                    title="Clear field"
                    onClick={() => onChangeValue(v.key, '')}
                  >
                    ✕
                  </button>
                ) : (
                  <button
                    type="button"
                    className="qvar-inline-btn"
                    title="Paste from clipboard"
                    onClick={() => handlePasteField(v.key, idx)}
                  >
                    Paste
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}