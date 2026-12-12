import { useState } from 'react';

const KEYWORDS = new Set([
  'SELECT', 'DISTINCT', 'FROM', 'WHERE', 'AND', 'OR', 'NOT', 'IN', 'IS', 'NULL',
  'AS', 'ON', 'JOIN', 'INNER', 'LEFT', 'RIGHT', 'FULL', 'OUTER', 'CROSS',
  'GROUP', 'BY', 'ORDER', 'ASC', 'DESC', 'HAVING', 'LIMIT', 'OFFSET',
  'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'ALTER',
  'DROP', 'TABLE', 'UNION', 'ALL', 'CASE', 'WHEN', 'THEN', 'ELSE', 'END',
  'LIKE', 'ILIKE', 'BETWEEN', 'EXISTS', 'TRUE', 'FALSE', 'COUNT', 'SUM',
  'AVG', 'MIN', 'MAX', 'COALESCE', 'CAST', 'RETURNING', 'WITH'
]);

const TOKEN_REGEX = /(--.*$|'(?:''|[^'])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

function highlightLine(line) {
  const parts = [];
  let lastIndex = 0;
  let match;
  TOKEN_REGEX.lastIndex = 0;

  while ((match = TOKEN_REGEX.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const token = match[0];
    let cls = null;

    if (token.startsWith('--')) {
      cls = 'sql-tok-comment';
    } else if (token.startsWith("'")) {
      cls = 'sql-tok-string';
    } else if (/^\d/.test(token)) {
      cls = 'sql-tok-number';
    } else if (KEYWORDS.has(token.toUpperCase())) {
      cls = 'sql-tok-keyword';
    }

    parts.push(
      cls ? (
        <span key={`${match.index}-${token}`} className={cls}>
          {token}
        </span>
      ) : (
        token
      )
    );
    lastIndex = match.index + token.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }
  return parts.length ? parts : ' ';
}

export default function SqlCodeBlock({ sql = '', compact = false, wrapped = false }) {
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
                <td className="sql-line">{highlightLine(line)}</td>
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