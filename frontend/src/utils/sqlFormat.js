const CLAUSE_REGEX =
  /\b(LEFT OUTER JOIN|RIGHT OUTER JOIN|FULL OUTER JOIN|INNER JOIN|LEFT JOIN|RIGHT JOIN|FULL JOIN|CROSS JOIN|INSERT INTO|DELETE FROM|GROUP BY|ORDER BY|UNION ALL|SELECT|FROM|JOIN|WHERE|HAVING|LIMIT|OFFSET|UNION|UPDATE|SET|VALUES)\b/gi;

const UPPER_KEYWORDS =
  /\b(distinct|as|on|in|not|is|null|ilike|like|between|case|when|then|else|end|asc|desc|true|false)\b/gi;

export function formatSql(raw = '') {
  if (!raw || !raw.trim()) return '';

  // Protect single-quoted strings so values inside quotes are untouched
  const strings = [];
  let sql = raw.replace(/'(?:''|[^'])*'/g, (match) => {
    const idx = strings.length;
    strings.push(match);
    return `__STR_${idx}__`;
  });

  sql = sql.replace(/\s+/g, ' ').trim();

  // Put major clauses on clean lines (longest multi-word clauses match first)
  sql = sql.replace(CLAUSE_REGEX, (m) => `\n${m.toUpperCase()}`);
  sql = sql.replace(/\b(AND|OR)\b/gi, (m) => `\n  ${m.toUpperCase()}`);
  sql = sql.replace(UPPER_KEYWORDS, (m) => m.toUpperCase());
  sql = sql.replace(/,\s*/g, ',\n  ');

  // Restore protected string literals
  sql = sql.replace(/__STR_(\d+)__/g, (_, i) => strings[Number(i)]);

  return sql.trim();
}