import { useState } from 'react';
import { getVarEffectiveValue, splitBySqlVars } from '../utils/sqlVars.js';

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

function renderVarToken(part, values, key) {
  const filled = getVarEffectiveValue(part, values);
  if (filled !== '') {
    return (
      <span
        key={key}
        className="sql-tok-var-filled"
        title={`Dynamic field: ${part.key}`}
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

function highlightLine(line, values) {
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
                ? renderVarToken(sp, values, `${match.index}-sv-${i}`)
                : sp.value
            )}
          </span>
        );
      } else {
        parts.push(
          <span key={`${match.index}-s`} className="sql-tok-string">
            {token}
          </span>
        );
      }
    } else if (token.startsWith('{{')) {
      const sub = splitBySqlVars(token)[0];
      if (sub && sub.type === 'var') {
        parts.push(renderVarToken(sub, values, `${match.index}-v`));
      } else {
        parts.push(token);
      }
    } else if (/^\d/.test(token)) {
      parts.push(
        <span key={`${match.index}-n`} className="sql-tok-number">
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
  wrapped = false
}) {
  const [expanded, setExpanded] = useState(false);
  const allLines = sql.replace(/\r\n/g, '\n').split('\n');
  const maxCollapsed = compact ? 5 : 16;
  const isLong = allLines.length > maxCollapsed;
  const visibleLines = isLong && !expanded ? allLines.slice(0, maxCollapsed) : allLines;

  return (
    <div className={`sql-white-wrap ${compact ? 'compact' : ''}`}>
      <div className={`sql-white-scroll ${wrapped ? 'wrapped' : ''}`}>
        <table className="sql-code-table">
          <tbody>
            {visibleLines.map((line, i) => (
              <tr key={i}>
                {!compact && <td className="sql-ln">{i + 1}</td>}
                <td className="sql-line">{highlightLine(line, varValues)}</td>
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