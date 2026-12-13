export function splitBySqlVars(text = '') {
  const regex = /\{\{\s*([A-Za-z0-9_ .-]+?)(?::([^}]*))?\s*\}\}/g;
  const parts = [];
  let last = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > last) {
      parts.push({ type: 'text', value: text.slice(last, match.index) });
    }
    parts.push({
      type: 'var',
      raw: match[0],
      key: match[1].trim(),
      defaultValue: match[2] !== undefined ? match[2] : ''
    });
    last = match.index + match[0].length;
  }

  if (last < text.length) {
    parts.push({ type: 'text', value: text.slice(last) });
  }
  return parts;
}

export function extractSqlVars(sql = '') {
  const seen = new Map();
  for (const part of splitBySqlVars(sql)) {
    if (part.type === 'var' && !seen.has(part.key)) {
      seen.set(part.key, {
        key: part.key,
        defaultValue: part.defaultValue
      });
    }
  }
  return Array.from(seen.values());
}

export function getVarEffectiveValue(varDef, values = {}) {
  const typed = values[varDef.key];
  if (typed !== undefined && typed !== '') return typed;
  if (varDef.defaultValue !== undefined && varDef.defaultValue !== '') return varDef.defaultValue;
  return '';
}

export function resolveSqlVars(sql = '', values = {}) {
  return splitBySqlVars(sql)
    .map((part) => {
      if (part.type !== 'var') return part.value;
      const val = getVarEffectiveValue(part, values);
      return val !== '' ? val : part.raw;
    })
    .join('');
}

export function countUnfilledVars(sql = '', values = {}) {
  const vars = extractSqlVars(sql);
  return vars.filter((v) => getVarEffectiveValue(v, values) === '').length;
}

// Suggests nearby SQL column name (e.g. "ins_company_name ilike 'X'" -> "ins_company_name")
export function suggestVarName(sql = '', selectionStart = 0) {
  const before = sql.slice(Math.max(0, selectionStart - 64), selectionStart);
  const colMatch = before.match(/([A-Za-z_][A-Za-z0-9_]*)\s*(?:=|!=|<>|i?like|in\s*\(?)\s*'?$/i);
  if (colMatch) {
    return colMatch[1].toLowerCase();
  }
  return 'value';
}

// Replaces selected SQL text with {{varName}}, preserving outer single quotes if selected
export function wrapSelectionAsVar(sql = '', start = 0, end = 0, rawName = 'value') {
  const cleanName = rawName.trim().replace(/[{}]/g, '').replace(/\s+/g, '_') || 'value';
  const selected = sql.slice(start, end);
  let replacement = `{{${cleanName}}}`;

  if (selected.length >= 2 && selected.startsWith("'") && selected.endsWith("'")) {
    replacement = `'{{${cleanName}}}'`;
  }

  const nextSql = sql.slice(0, start) + replacement + sql.slice(end);
  const cursorPos = start + replacement.length;
  return { nextSql, cursorPos };
}