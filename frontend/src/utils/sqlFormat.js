const BREAK_KEYWORDS = [
  'SELECT', 'FROM', 'LEFT OUTER JOIN', 'RIGHT OUTER JOIN', 'LEFT JOIN',
  'RIGHT JOIN', 'INNER JOIN', 'FULL JOIN', 'JOIN', 'WHERE', 'GROUP BY',
  'ORDER BY', 'HAVING', 'LIMIT', 'OFFSET', 'UNION ALL', 'UNION', 'SET',
  'VALUES', 'INSERT INTO', 'UPDATE', 'DELETE FROM'
];

export function formatSql(raw = '') {
  let sql = raw.replace(/\s+/g, ' ').trim();
  if (!sql) return '';

  for (const kw of BREAK_KEYWORDS) {
    const regex = new RegExp(`\\b${kw}\\b`, 'gi');
    sql = sql.replace(regex, `\n${kw}`);
  }
  sql = sql.replace(/\b(AND|OR)\b/gi, '\n  $1');
  sql = sql.replace(/,\s*/g, ',\n  ');
  return sql.trim();
}