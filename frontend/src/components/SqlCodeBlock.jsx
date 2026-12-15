import { useState } from 'react';
import { getVarEffectiveValue, resolveSqlVars, splitBySqlVars } from '../utils/sqlVars.js';

const KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL',
  'AS', 'ON', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS',
  'GROUP', 'BY', 'ORDER', 'ASC', 'DESC', 'HAVING', 'LIMIT', 'OFFSET',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'ALTER',
  'DROP', 'TABLE', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'LIKE', 'ILIKE', 'BETWEEN', 'EXISTS', 'TRUE', 'FALSE', 'COUNT', 'SUM',
  'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST', 'RETURNING', 'WITH'
]);

const TOKEN_REGEX =
    /(--.*$|'(?:''|[^'])*'|\{\{[^}]+\}\}|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

function renderVarToken(part, values, key, onCopyToken) {
  const filled = getVarEffectiveValue(part, values);
  if (filled !== '') {
    return (
        <span
            key={key}
            className="sql-tok-var-filled iw-copy-token"
            title={`Dynamic field "${part.key}" — click to copy value`}
            onClick={(e) => {
              e.stopPropagation();
              onCopyToken(filled);
            }}
        >
        {filled}
      </span>
    );
  }
  return (
      <span
          key={key}
          className="sql-tok-var-empty"
          title={`Fill "${part.key}" above`}
      >
      {part.raw}
    </span>
  );
}

function highlightLine(line, values, onCopyToken) {
  const parts = [];
  let lastIndex = 0;
  let match;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];

    if (token.startsWith('--')) {
      parts.push(
          <span key={`${match.index}-c`} className="sql-tok-comment">
          {token}
        </span>
      );
    } else if (token.startsWith("'")) {
      if (token.includes('{{')) {
        const subParts = splitBySqlVars(token);
        parts.push(
            <span key={`${match.index}-s`} className="sql-tok-string">
            {subParts.map((sp, i) =>
                sp.type === 'var'
                    ? renderVarToken(sp, values, `${match.index}-sv-${i}`, onCopyToken)
                    : sp.value
            )}
          </span>
        );
      } else {
        const cleanVal = token.slice(1, -1).replace(/''/g, "'");
        parts.push(
            <span
                key={`${match.index}-s`}
                className="sql-tok-string iw-copy-token"
                title={cleanVal ? `Click to copy: ${cleanVal}` : undefined}
                onClick={(e) => {
                  if (!cleanVal) return;
                  e.stopPropagation();
                  onCopyToken(cleanVal);
                }}
            >
            {token}
          </span>
        );
      }
    } else if (token.startsWith('{{')) {
      const sub = splitBySqlVars(token)[0];
      if (sub && sub.type === 'var') {
        parts.push(renderVarToken(sub, values, `${match.index}-v`, onCopyToken));
      } else {
        parts.push(token);
      }
    } else if (/^\d/.test(token)) {
      parts.push(
          <span
              key={`${match.index}-n`}
              className="sql-tok-number iw-copy-token"
              title={`Click to copy: ${token}`}
              onClick={(e) => {
                e.stopPropagation();
                onCopyToken(token);
              }}
          >
          {token}
        </span>
      );
    } else if (KEYWORDS.has(token.toUpperCase())) {
      parts.push(
          <span key={`${match.index}-k`} className="sql-tok-keyword">
          {token}
        </span>
      );
    } else {
      parts.push(token);
    }

    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length ? parts : ' ';
}

export default function SqlCodeBlock({
                                       sql = '',
                                       varValues = {},
                                       compact = false,
                                       wrapped = false,
                                       onNotify
                                     }) {
  const [expanded, setExpanded] = useState(false);
  const [copiedLineIdx, setCopiedLineIdx] = useState(null);

  const allLines = sql.replace(/\r\n/g, '\n').split('\n');
  const maxCollapsed = compact ? 5 : 14;
  const isLong = allLines.length > maxCollapsed;
  const visibleLines = isLong && !expanded ? allLines.slice(0, maxCollapsed) : allLines;

  function copyToken(val) {
    if (!val) return;
    navigator.clipboard?.writeText(val);
    onNotify?.(`Copied: ${val}`);
  }

  function copyLine(line, idx) {
    const resolved = resolveSqlVars(line, varValues).trim();
    if (!resolved) return;
    navigator.clipboard?.writeText(resolved);
    setCopiedLineIdx(idx);
    onNotify?.('SQL line copied');
    setTimeout(() => setCopiedLineIdx((curr) => (curr === idx ? null : curr)), 1100);
  }

  return (
      <div className={`sql-white-wrap ${compact ? 'compact' : ''}`}>
        <div className={`sql-white-scroll ${wrapped ? 'wrapped' : ''}`}>
          <table className="sql-code-table">
            <tbody>
            {visibleLines.map((line, i) => (
                <tr key={i} className="iw-sql-row">
                  {!compact && <td className="sql-ln">{i + 1}</td>}
                  <td className="sql-line">{highlightLine(line, varValues, copyToken)}</td>
                  {!compact && (
                      <td className="iw-sql-line-act">
                        {line.trim() && (
                            <button
                                type="button"
                                className={`iw-sql-line-copy ${copiedLineIdx === i ? 'copied' : ''}`}
                                title="Copy this line"
                                onClick={() => copyLine(line, i)}
                            >
                              {copiedLineIdx === i ? '✓' : 'Copy'}
                            </button>
                        )}
                      </td>
                  )}
                </tr>
            ))}
            </tbody>
          </table>
        </div>
        {isLong && (
            <button
                type="button"
                className="sql-expand-bar"
                onClick={() => setExpanded((v) => !v)}
            >
              {expanded ? 'Collapse SQL' : `Show all ${allLines.length} lines`}
            </button>
        )}
      </div>
  );
}
